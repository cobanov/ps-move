//! Two independent one-bit masks. Use the outer contour so a clipped white
//! highlight inside a sphere does not shrink its measured diameter.
use super::{H, W};
use std::f64::consts::{PI, SQRT_2};

#[derive(Clone, Copy, Default)]
struct Point(f64, f64);
impl Point {
    fn distance2(self, other: Self) -> f64 {
        (self.0 - other.0).powi(2) + (self.1 - other.1).powi(2)
    }
}
#[derive(Clone, Copy)]
struct Circle {
    center: Point,
    radius2: f64,
}
impl Circle {
    fn outside(self, p: Point) -> bool {
        self.center.distance2(p) > self.radius2 + 1e-6
    }
    fn pair(a: Point, b: Point) -> Self {
        let center = Point((a.0 + b.0) * 0.5, (a.1 + b.1) * 0.5);
        Self {
            center,
            radius2: center.distance2(a),
        }
    }
    fn through(a: Point, b: Point, c: Point) -> Self {
        let (x, y, u, v) = (b.0 - a.0, b.1 - a.1, c.0 - a.0, c.1 - a.1);
        let det = 2. * (x * v - y * u);
        if det.abs() < 1e-9 {
            return [Self::pair(a, b), Self::pair(a, c), Self::pair(b, c)]
                .into_iter()
                .max_by(|a, b| a.radius2.total_cmp(&b.radius2))
                .unwrap();
        }
        let r = a.distance2(b);
        let s = a.distance2(c);
        let center = Point(a.0 + (r * v - s * y) / det, a.1 + (s * x - r * u) / det);
        Self {
            center,
            radius2: center.distance2(a),
        }
    }
}

// Incremental minimum enclosing circle. Shuffle the traversal order so adjacent
// points on a long arc do not repeatedly expand the circle. Keep replay stable.
fn enclosing(points: &mut [Point]) -> Circle {
    let mut seed = 17_u32;
    for i in (1..points.len()).rev() {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        points.swap(i, (seed as usize) % (i + 1));
    }
    let mut disk = Circle::pair(points[0], points[0]);
    for (i, &a) in points.iter().enumerate() {
        if !disk.outside(a) {
            continue;
        }
        disk = Circle::pair(a, a);
        for (j, &b) in points[..i].iter().enumerate() {
            if !disk.outside(b) {
                continue;
            }
            disk = Circle::pair(a, b);
            for &c in &points[..j] {
                if disk.outside(c) {
                    disk = Circle::through(a, b, c)
                }
            }
        }
    }
    disk
}

// 3x3 closing, dilating then eroding each channel. Border candidates are
// rejected, and padding the outside with zero prevents row wrap.
fn morphology<const DILATE: bool>(src: &[u8], dst: &mut [u8]) {
    for y in 1..H - 1 {
        let i = y * W;
        for x in 1..W - 1 {
            let p = i + x;
            let row = |j: usize| {
                if DILATE {
                    src[j - 1] | src[j] | src[j + 1]
                } else {
                    src[j - 1] & src[j] & src[j + 1]
                }
            };
            dst[p] = if DILATE {
                row(p - W) | row(p) | row(p + W)
            } else {
                row(p - W) & row(p) & row(p + W)
            };
        }
    }
}
const OFFSETS: [isize; 8] = [
    1,
    W as isize + 1,
    W as isize,
    W as isize - 1,
    -1,
    -(W as isize) - 1,
    -(W as isize),
    1 - W as isize,
];

pub(super) struct Regions {
    pub mask: Vec<u8>,
    buffer: Vec<u8>,
    stack: Vec<usize>,
    outline: Vec<Point>,
}
impl Default for Regions {
    fn default() -> Self {
        Self {
            mask: vec![0; W * H],
            buffer: vec![0; W * H],
            stack: Vec::new(),
            outline: Vec::new(),
        }
    }
}
pub(super) struct Candidate {
    pub x: f64,
    pub y: f64,
    pub area: f64,
    pub fill: f64,
    pub circularity: f64,
    pub light: f64,
    pub sat: f64,
}
impl Regions {
    pub fn close(&mut self) {
        morphology::<true>(&self.mask, &mut self.buffer);
        // Dilation must reach the outer row too. A zero border here would
        // make clipped spheres appear to start two pixels inside the frame.
        for x in 1..W - 1 {
            for (y, inner) in [(0, W), ((H - 1) * W, (H - 2) * W)] {
                let strip = |p: usize| self.mask[p - 1] | self.mask[p] | self.mask[p + 1];
                self.buffer[y + x] = strip(y + x) | strip(inner + x);
            }
        }
        for y in 1..H - 1 {
            for (x, inner) in [(0, 1), (W - 1, W - 2)] {
                let strip = |p: usize| self.mask[p - W] | self.mask[p] | self.mask[p + W];
                self.buffer[y * W + x] = strip(y * W + x) | strip(y * W + inner);
            }
        }
        morphology::<false>(&self.buffer, &mut self.mask);
        self.mask[..W].fill(0);
        self.mask[W * (H - 1)..].fill(0);
        for row in self.mask.as_chunks_mut::<W>().0 {
            row[0] = 0;
            row[W - 1] = 0;
        }
    }
    // Bits 0/1 mark colour, bits 2/3 mark visited pixels. Maintain the original
    // shape for contour tracing even after marking a component visited.
    pub fn next(&self, p: usize) -> u8 {
        self.mask[p] & !(self.mask[p] >> 2) & 3
    }
    pub fn candidate(&mut self, start: usize, bit: u8, bytes: &[u8]) -> Option<Candidate> {
        let mut bounds = (W, H, 0, 0);
        let seen = bit << 2;
        self.mask[start] |= seen;
        self.stack.push(start);
        let mut count = 0;
        while let Some(p) = self.stack.pop() {
            let (x, y) = (p % W, p / W);
            bounds = (
                bounds.0.min(x),
                bounds.1.min(y),
                bounds.2.max(x),
                bounds.3.max(y),
            );
            count += 1;
            for step in OFFSETS {
                let n = p.wrapping_add_signed(step);
                if self.mask[n] & (bit | seen) == bit {
                    self.mask[n] |= seen;
                    self.stack.push(n);
                }
            }
        }
        let (left, top, right, bottom) = bounds;
        let (w, h) = (right - left + 1, bottom - top + 1);
        if count < 5
            || left <= 1
            || top <= 1
            || right >= W - 2
            || bottom >= H - 2
            || w.min(h) < 5
            || (w.min(h) as f64) < 0.61 * w.max(h) as f64
            || w * h > 100_000
        {
            return None;
        }
        let (area, perimeter) = self.trace(start, bit, count)?;
        if !(20.0..=24000.).contains(&area) {
            return None;
        }
        let circularity = (4. * PI * area / perimeter.powi(2)).min(1.);
        if circularity < 0.52 {
            return None;
        }
        let disk = enclosing(&mut self.outline);
        let fill = area / (PI * disk.radius2);
        if fill < 0.51 {
            return None;
        }
        let (mut peak, mut sat, mut size) = (0u32, 0u32, 0u32);
        for y in top..=bottom {
            for p in y * W + left..=y * W + right {
                if self.mask[p] & bit == 0 {
                    continue;
                }
                let pixel = &bytes[3 * p..3 * p + 3];
                let hi = u32::from(*pixel.iter().max().unwrap());
                let lo = u32::from(*pixel.iter().min().unwrap());
                peak += hi;
                sat += (255 * (hi - lo) + hi / 2) / hi.max(1);
                size += 1;
            }
        }
        let light = f64::from(peak) / f64::from(size);
        if light < 85. || f64::from(size) < 0.17 * area {
            return None;
        }
        Some(Candidate {
            x: disk.center.0,
            y: disk.center.1,
            area,
            fill,
            circularity,
            light,
            sat: f64::from(sat) / f64::from(size),
        })
    }
    fn trace(&mut self, start: usize, bit: u8, count: usize) -> Option<(f64, f64)> {
        self.outline.clear();
        let (mut p, mut first, mut back) = (start, None, 4);
        let (mut area2, mut perimeter) = (0i64, 0.);
        // Trace the outside from the first pixel on the top row. A narrow
        // neck may revisit a pixel, so terminate only at the first directed edge.
        for _ in 0..=count * 8 {
            let dir = (1..=8)
                .map(|step| (back + step) % 8)
                .find(|&d| self.mask[p.wrapping_add_signed(OFFSETS[d])] & bit != 0)?;
            let q = p.wrapping_add_signed(OFFSETS[dir]);
            if p == start && first == Some(q) {
                return Some((area2.abs() as f64 * 0.5, perimeter));
            }
            first.get_or_insert(q);
            self.outline.push(Point((p % W) as f64, (p / W) as f64));
            area2 += ((p % W) * (q / W)) as i64 - ((p / W) * (q % W)) as i64;
            perimeter += if dir % 2 == 0 { 1. } else { SQRT_2 };
            if perimeter > 780. {
                return None;
            } // cannot satisfy area and circularity limits
            p = q;
            back = (dir + 4) % 8;
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn disk_covers_collinear_points_and_an_offset_triangle() {
        let mut line = [Point(2., 8.), Point(3., 8.), Point(6., 8.), Point(3., 8.)];
        let disk = enclosing(&mut line);
        assert_eq!(disk.center.distance2(Point(4., 8.)), 0.);
        assert_eq!(disk.radius2, 4.);
        let mut triangle = [Point(15., 8.), Point(7., 12.), Point(7., 4.)];
        let disk = enclosing(&mut triangle);
        assert!(disk.center.distance2(Point(10., 8.)) < 1e-10);
        assert!((disk.radius2 - 25.).abs() < 1e-10);
    }

    #[test]
    fn closing_overlapping_masks_keeps_both_bits_independent() {
        let mut regions = Regions::default();
        let p = 10 * W + 50;
        for y in 0..3 {
            for x in 0..3 {
                regions.mask[p + y * W + x] |= 1;
                regions.mask[p + y * W + x + 1] |= 2;
            }
        }
        regions.mask[p + W + 1] = 0;
        regions.close();
        assert_eq!(&regions.mask[p + W..p + W + 4], &[1, 3, 3, 2]);
    }
}
