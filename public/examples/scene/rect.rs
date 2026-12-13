use vello_gpu::kurbo::{Rect, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let origin = (40.0, 40.0);
    let size = (200.0, 120.0);
    let rect = Rect::from_origin_size(origin, size);
    let stroke = Stroke::new(6.0);
    let fill = Color::from_rgb8(198, 188, 255);
    let outline = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(rect, fill));
    scene.stroke(StrokeDraw::new(rect, &stroke, outline));
}
