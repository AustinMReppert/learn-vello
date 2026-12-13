use vello_gpu::kurbo::{CubicBez, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let start = (40.0, 160.0);
    let control1 = (80.0, 20.0);
    let control2 = (200.0, 240.0);
    let end = (240.0, 100.0);
    let curve = CubicBez::new(start, control1, control2, end);
    let path = curve.to_path(0.1);
    let stroke = Stroke::new(8.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.stroke(StrokeDraw::new(&path, &stroke, color));
}
