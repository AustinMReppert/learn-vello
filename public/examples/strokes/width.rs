use vello_gpu::kurbo::{Line, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let color = Color::from_rgb8(95, 73, 235);

    for (y, width) in [(50.0, 2.0), (110.0, 8.0), (170.0, 24.0)] {
        let line = Line::new((40.0, y), (240.0, y));
        let path = line.to_path(0.1);
        let stroke = Stroke::new(width);
        scene.stroke(StrokeDraw::new(&path, &stroke, color));
    }
}
