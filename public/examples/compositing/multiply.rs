use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::{BlendMode, Color, Compose, Mix};
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let backdrop = Rect::new(32.0, 32.0, 168.0, 168.0);
    let source = Rect::new(104.0, 96.0, 240.0, 232.0);
    let blue = Color::from_rgb8(39, 168, 232);
    let pink = Color::from_rgb8(239, 99, 162);
    scene.fill(FillDraw::new(backdrop, blue));

    let mode = BlendMode::new(Mix::Multiply, Compose::SrcOver);
    let layer = Layer::default().with_blend_mode(mode);
    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(source, pink));
    scene.pop_layer();
}
