use vello_gpu::kurbo::{Affine, Rect, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(60.0, 80.0, 180.0, 200.0);
    let transform = Affine::scale_non_uniform(1.5, 0.75);
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(rect, color).with_transform(transform));

    // Outline the rectangle in its original position.
    let outline = Color::from_rgb8(30, 36, 62);
    scene.stroke(StrokeDraw::new(rect, &Stroke::new(2.0), outline));
}
