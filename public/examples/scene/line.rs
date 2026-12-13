use vello_gpu::kurbo::{Line, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let line = Line::new((40.0, 180.0), (240.0, 60.0));
    let path = line.to_path(0.1);
    let stroke = Stroke::new(8.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.stroke(StrokeDraw::new(&path, &stroke, color));
}
