use vello_gpu::kurbo::{Affine, Rect, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(30.0, 30.0, 160.0, 120.0);
    let transform = Affine::translate((90.0, 100.0));
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(rect, color).with_transform(transform));

    // Outline the rectangle in its original position.
    let outline = Color::from_rgb8(30, 36, 62);
    scene.stroke(StrokeDraw::new(rect, &Stroke::new(2.0), outline));
}
