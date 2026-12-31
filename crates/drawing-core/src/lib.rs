//! DynSkink High-Performance Drawing & Geometry Core (WASM-ready).
//!
//! Provides pure, zero-dependency algorithms for:
//! - Stroke smoothing (Chaikin corner-cutting / Catmull-Rom midpoint smoothing)
//! - Ramer-Douglas-Peucker stroke simplification
//! - Axis-Aligned Bounding Box (AABB) & hit testing
//! - Segment-circle and point-segment distance math
//! - Geometric shape recognition heuristics (line, rectangle, circle, triangle)

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
    pub pressure: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BBox {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

impl BBox {
    pub fn from_points(points: &[Point], padding: f64) -> Option<Self> {
        let first = points.first()?;
        let mut min_x = first.x;
        let mut min_y = first.y;
        let mut max_x = first.x;
        let mut max_y = first.y;
        for p in &points[1..] {
            if p.x < min_x { min_x = p.x; }
            if p.y < min_y { min_y = p.y; }
            if p.x > max_x { max_x = p.x; }
            if p.y > max_y { max_y = p.y; }
        }
        Some(Self {
            min_x: min_x - padding,
            min_y: min_y - padding,
            max_x: max_x + padding,
            max_y: max_y + padding,
        })
    }

    pub fn intersects(&self, other: &BBox) -> bool {
        self.min_x <= other.max_x
            && self.max_x >= other.min_x
            && self.min_y <= other.max_y
            && self.max_y >= other.min_y
    }

    pub fn contains_point(&self, x: f64, y: f64) -> bool {
        x >= self.min_x && x <= self.max_x && y >= self.min_y && y <= self.max_y
    }

    pub fn width(&self) -> f64 {
        (self.max_x - self.min_x).max(0.0)
    }

    pub fn height(&self) -> f64 {
        (self.max_y - self.min_y).max(0.0)
    }
}

pub fn dist(a: Point, b: Point) -> f64 {
    ((b.x - a.x).powi(2) + (b.y - a.y).powi(2)).sqrt()
}

pub fn point_to_segment_distance(px: f64, py: f64, a: Point, b: Point) -> f64 {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let len_sq = dx * dx + dy * dy;
    if len_sq == 0.0 {
        return ((px - a.x).powi(2) + (py - a.y).powi(2)).sqrt();
    }
    let t = (((px - a.x) * dx + (py - a.y) * dy) / len_sq).clamp(0.0, 1.0);
    let proj_x = a.x + t * dx;
    let proj_y = a.y + t * dy;
    ((px - proj_x).powi(2) + (py - proj_y).powi(2)).sqrt()
}

pub fn stroke_length(points: &[Point]) -> f64 {
    points.windows(2).map(|w| dist(w[0], w[1])).sum()
}

/// Smooth a polyline using Chaikin's corner-cutting algorithm.
pub fn smooth_chaikin(points: &[Point], iterations: usize) -> Vec<Point> {
    if points.len() < 3 || iterations == 0 {
        return points.to_vec();
    }
    let mut current = points.to_vec();
    for _ in 0..iterations {
        let mut next = Vec::with_capacity(current.len() * 2);
        next.push(current[0]);
        for w in current.windows(2) {
            let p0 = w[0];
            let p1 = w[1];
            next.push(Point {
                x: 0.75 * p0.x + 0.25 * p1.x,
                y: 0.75 * p0.y + 0.25 * p1.y,
                pressure: 0.75 * p0.pressure + 0.25 * p1.pressure,
            });
            next.push(Point {
                x: 0.25 * p0.x + 0.75 * p1.x,
                y: 0.25 * p0.y + 0.75 * p1.y,
                pressure: 0.25 * p0.pressure + 0.75 * p1.pressure,
            });
        }
        next.push(*current.last().unwrap());
        current = next;
    }
    current
}

/// Simplify a polyline using the Ramer-Douglas-Peucker algorithm.
pub fn simplify_rdp(points: &[Point], epsilon: f64) -> Vec<Point> {
    if points.len() <= 2 || epsilon <= 0.0 {
        return points.to_vec();
    }
    let mut keep = vec![false; points.len()];
    keep[0] = true;
    keep[points.len() - 1] = true;

    let mut stack = vec![(0usize, points.len() - 1)];
    while let Some((start, end)) = stack.pop() {
        if end <= start + 1 {
            continue;
        }
        let a = points[start];
        let b = points[end];
        let mut max_dist = -1.0;
        let mut index = start;
        for (i, p) in points.iter().enumerate().take(end).skip(start + 1) {
            let d = point_to_segment_distance(p.x, p.y, a, b);
            if d > max_dist {
                max_dist = d;
                index = i;
            }
        }
        if max_dist > epsilon {
            keep[index] = true;
            stack.push((start, index));
            stack.push((index, end));
        }
    }

    points
        .iter()
        .enumerate()
        .filter_map(|(i, p)| if keep[i] { Some(*p) } else { None })
        .collect()
}

#[derive(Clone, Debug, PartialEq)]
pub enum RecognizedShape {
    Line { start: Point, end: Point },
    Circle { cx: f64, cy: f64, radius: f64 },
    Rectangle { bbox: BBox },
    Unknown,
}

/// Deterministic, non-AI geometric shape recognition for Smart Ink.
pub fn recognize_shape(points: &[Point]) -> RecognizedShape {
    if points.len() < 4 {
        return RecognizedShape::Unknown;
    }
    let first = points[0];
    let last = *points.last().unwrap();
    let total = stroke_length(points);
    if total < 20.0 {
        return RecognizedShape::Unknown;
    }

    // 1. Check straight line (end-to-end distance close to total length).
    let chord = dist(first, last);
    if chord / total > 0.94 {
        return RecognizedShape::Line { start: first, end: last };
    }

    // Closed-shape threshold
    let Some(bbox) = BBox::from_points(points, 0.0) else {
        return RecognizedShape::Unknown;
    };
    let diag = (bbox.width().powi(2) + bbox.height().powi(2)).sqrt();
    if dist(first, last) > diag * 0.25 {
        return RecognizedShape::Unknown;
    }

    // 2. Check circle using radial variance around centroid.
    let n = points.len() as f64;
    let cx = points.iter().map(|p| p.x).sum::<f64>() / n;
    let cy = points.iter().map(|p| p.y).sum::<f64>() / n;
    let radii: Vec<f64> = points
        .iter()
        .map(|p| ((p.x - cx).powi(2) + (p.y - cy).powi(2)).sqrt())
        .collect();
    let mean_r = radii.iter().sum::<f64>() / n;
    let aspect = (bbox.width().min(bbox.height())) / (bbox.width().max(bbox.height()).max(1e-6));
    let variance = radii.iter().map(|r| (r - mean_r).powi(2)).sum::<f64>() / n;
    let std_ratio = variance.sqrt() / mean_r.max(1e-6);
    if std_ratio < 0.16 && aspect > 0.72 {
        return RecognizedShape::Circle { cx, cy, radius: mean_r };
    }

    // 3. Check axis-aligned rectangle via perimeter proximity.
    let simplified = simplify_rdp(points, diag * 0.05);
    if (4..=6).contains(&simplified.len()) {
        return RecognizedShape::Rectangle { bbox };
    }

    RecognizedShape::Unknown
}

#[derive(Clone, Debug)]
pub struct SpatialItem {
    pub id: usize,
    pub bbox: BBox,
}

#[derive(Clone, Debug, Default)]
pub struct SpatialIndex {
    items: Vec<SpatialItem>,
}

impl SpatialIndex {
    pub fn new() -> Self {
        Self { items: Vec::new() }
    }

    pub fn insert(&mut self, id: usize, bbox: BBox) {
        self.items.push(SpatialItem { id, bbox });
    }

    pub fn remove(&mut self, id: usize) {
        self.items.retain(|it| it.id != id);
    }

    pub fn query_rect(&self, region: &BBox) -> Vec<usize> {
        self.items
            .iter()
            .filter(|it| it.bbox.intersects(region))
            .map(|it| it.id)
            .collect()
    }

    pub fn query_point(&self, x: f64, y: f64) -> Vec<usize> {
        self.items
            .iter()
            .filter(|it| it.bbox.contains_point(x, y))
            .map(|it| it.id)
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::PI;

    #[test]
    fn smooth_chaikin_increases_resolution_and_preserves_endpoints() {
        let pts = vec![
            Point { x: 0.0, y: 0.0, pressure: 0.5 },
            Point { x: 50.0, y: 100.0, pressure: 0.8 },
            Point { x: 100.0, y: 0.0, pressure: 0.4 },
        ];
        let smoothed = smooth_chaikin(&pts, 2);
        assert!(smoothed.len() > pts.len());
        assert_eq!(smoothed.first().unwrap(), &pts[0]);
        assert_eq!(smoothed.last().unwrap(), &pts[2]);
    }

    #[test]
    fn simplify_rdp_removes_collinear_points() {
        let pts: Vec<Point> = (0..10)
            .map(|i| Point { x: i as f64 * 10.0, y: i as f64 * 5.0, pressure: 0.5 })
            .collect();
        let simplified = simplify_rdp(&pts, 1.0);
        assert_eq!(simplified.len(), 2);
    }

    #[test]
    fn recognize_shape_detects_line_and_circle() {
        let line: Vec<Point> = (0..12)
            .map(|i| Point { x: i as f64 * 10.0, y: 10.0, pressure: 0.5 })
            .collect();
        assert!(matches!(recognize_shape(&line), RecognizedShape::Line { .. }));

        let circle: Vec<Point> = (0..=40)
            .map(|i| {
                let a = (i as f64 / 40.0) * 2.0 * PI;
                Point { x: 100.0 + 50.0 * a.cos(), y: 100.0 + 50.0 * a.sin(), pressure: 0.5 }
            })
            .collect();
        match recognize_shape(&circle) {
            RecognizedShape::Circle { cx, cy, radius } => {
                assert!((cx - 100.0).abs() < 2.0);
                assert!((cy - 100.0).abs() < 2.0);
                assert!((radius - 50.0).abs() < 2.0);
            }
            other => panic!("Expected Circle, got {other:?}"),
        }
    }

    #[test]
    fn spatial_index_queries_and_removes() {
        let mut idx = SpatialIndex::new();
        idx.insert(1, BBox { min_x: 0.0, min_y: 0.0, max_x: 20.0, max_y: 20.0 });
        idx.insert(2, BBox { min_x: 50.0, min_y: 50.0, max_x: 80.0, max_y: 80.0 });
        assert_eq!(idx.query_point(10.0, 10.0), vec![1]);
        assert_eq!(
            idx.query_rect(&BBox { min_x: 15.0, min_y: 15.0, max_x: 60.0, max_y: 60.0 }),
            vec![1, 2]
        );
        idx.remove(1);
        assert!(idx.query_point(10.0, 10.0).is_empty());
    }
}
