use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let clip = Rect::new(40.0, 40.0, 140.0, 180.0);
    let top = Rect::new(40.0, 40.0, 240.0, 100.0);
    let bottom = Rect::new(40.0, 120.0, 240.0, 180.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.push_clip(clip, Affine::IDENTITY);
    scene.fill(FillDraw::new(top, color));
    scene.pop_clip();

    scene.fill(FillDraw::new(bottom, color));
}
