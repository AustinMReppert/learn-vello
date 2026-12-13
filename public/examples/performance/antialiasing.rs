use vello_gpu::kurbo::{Circle, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let w = f64::from(scene.width());
    let h = f64::from(scene.height());
    let radius = (w * 0.2).min(h * 0.4);
    let left = Circle::new((w * 0.25, h * 0.5), radius).to_path(0.1);
    let right = Circle::new((w * 0.75, h * 0.5), radius).to_path(0.1);
    let color = Color::from_rgb8(64, 46, 180);

    // Default antialiasing on the left, binary coverage on the right.
    scene.fill(FillDraw::new(&left, color));
    scene.fill(FillDraw::new(&right, color).with_aliasing_threshold(128));
}
