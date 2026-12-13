use vello_gpu::kurbo::{Affine, Circle, Rect, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let clip = Rect::new(40.0, 40.0, 140.0, 240.0);
    let circle = Circle::new((140.0, 140.0), 100.0);
    let color = Color::from_rgb8(95, 73, 235);

    scene.push_clip(clip, Affine::IDENTITY);
    scene.fill(FillDraw::new(&circle.to_path(0.1), color));
    scene.pop_clip();
}
