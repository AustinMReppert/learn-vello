use vello_gpu::kurbo::{Circle, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let circle = Circle::new((120.0, 120.0), 80.0);
    let path = circle.to_path(0.1);
    let stroke = Stroke::new(8.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.stroke(StrokeDraw::new(&path, &stroke, color));
}
