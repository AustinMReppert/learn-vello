use vello_gpu::kurbo::Rect;
use vello_gpu::peniko::Color;
use vello_gpu::{BlurredRoundedRect, BlurredRoundedRectDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let shape = BlurredRoundedRect {
        rect: Rect::new(40.0, 40.0, 240.0, 160.0),
        radius: 24.0,
        std_dev: 8.0,
        color: Color::from_rgb8(95, 73, 235),
    };

    let draw = BlurredRoundedRectDraw::new(shape);
    scene.fill_blurred_rounded_rect(draw);
}
