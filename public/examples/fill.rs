use vello_gpu::kurbo::Rect;
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(40.0, 40.0, 240.0, 160.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.fill(FillDraw::new(rect, color));
}
