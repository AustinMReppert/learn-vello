use vello_gpu::kurbo::{Circle, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let w = f64::from(scene.width());
    let h = f64::from(scene.height());
    let center = (w / 2.0, h / 2.0);
    let radius = w.min(h) * 0.28;

    let circle = Circle::new(center, radius);
    let paint = Color::from_rgb8(95, 73, 235);
    scene.fill(FillDraw::new(&circle.to_path(0.1), paint));
}
