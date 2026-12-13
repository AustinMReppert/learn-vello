use std::f64::consts::PI;
use vello_gpu::kurbo::{Arc, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let center = (140.0, 120.0);
    let radii = (100.0, 80.0);
    let arc = Arc::new(center, radii, 0.0, 1.5 * PI, 0.0);
    let path = arc.to_path(0.1);
    let stroke = Stroke::new(8.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.stroke(StrokeDraw::new(&path, &stroke, color));
}
