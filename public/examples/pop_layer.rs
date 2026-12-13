use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let a = Rect::new(40.0, 40.0, 160.0, 160.0);
    let b = Rect::new(120.0, 100.0, 240.0, 220.0);
    let color = Color::from_rgb8(95, 73, 235);
    let layer = Layer::default().with_opacity(0.5);

    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(a, color));
    scene.pop_layer();

    scene.fill(FillDraw::new(b, color));
}
