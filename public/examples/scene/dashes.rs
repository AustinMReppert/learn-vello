use vello_gpu::kurbo::{Cap, Line, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let line = Line::new((30.0, 120.0), (250.0, 120.0));
    let path = line.to_path(0.1);
    let offset = 6.0;
    let stroke = Stroke::new(12.0)
        .with_caps(Cap::Butt)
        .with_dashes(offset, [24.0, 12.0]);
    let color = Color::from_rgb8(95, 73, 235);

    scene.stroke(StrokeDraw::new(&path, &stroke, color));
}
