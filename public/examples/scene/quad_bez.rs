use vello_gpu::kurbo::{QuadBez, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let start = (40.0, 200.0);
    let control = (140.0, 20.0);
    let end = (240.0, 200.0);
    let curve = QuadBez::new(start, control, end);
    let path = curve.to_path(0.1);
    let stroke = Stroke::new(8.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.stroke(StrokeDraw::new(&path, &stroke, color));
}
