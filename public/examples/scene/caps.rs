use vello_gpu::kurbo::{Cap, Line, Shape, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let color = Color::from_rgb8(95, 73, 235);
    let caps = [(60.0, Cap::Butt), (120.0, Cap::Square), (180.0, Cap::Round)];

    for (y, cap) in caps {
        let line = Line::new((54.0, y), (226.0, y));
        let path = line.to_path(0.1);
        let stroke = Stroke::new(24.0).with_caps(cap);
        scene.stroke(StrokeDraw::new(&path, &stroke, color));
    }
}
