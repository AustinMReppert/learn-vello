use vello_gpu::kurbo::Rect;
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let blue = Color::from_rgb8(95, 73, 235);
    let teal = Color::from_rgba8(14, 189, 170, 160);
    let left = Rect::new(30.0, 40.0, 160.0, 170.0);
    let right = Rect::new(110.0, 90.0, 240.0, 220.0);

    scene.fill(FillDraw::new(left, blue));
    scene.fill(FillDraw::new(right, teal));
}
