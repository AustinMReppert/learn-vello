use std::f64::consts::PI;
use vello_gpu::kurbo::{CircleSegment, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let center = (130.0, 130.0);
    let segment = CircleSegment::new(center, 100.0, 50.0, 0.0, 1.5 * PI);
    let path = segment.to_path(0.1);
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(&path, color));
}
