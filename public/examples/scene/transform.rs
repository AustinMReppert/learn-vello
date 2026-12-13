use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(0.0, 0.0, 100.0, 60.0);
    let color = Color::from_rgb8(95, 73, 235);
    let transform = Affine::translate((40.0, 40.0)) * Affine::scale(2.0);

    scene.fill(FillDraw::new(rect, color).with_transform(transform));
}
