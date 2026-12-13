use vello_gpu::kurbo::{Affine, Circle, Rect, Shape};
use vello_gpu::peniko::{Color, Compose};
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(40.0, 40.0, 240.0, 200.0);
    let hole = Circle::new((140.0, 120.0), 52.0).to_path(0.1);
    let color = Color::from_rgb8(95, 73, 235);

    scene.push_layer(Layer::default(), Affine::IDENTITY);
    scene.fill(FillDraw::new(rect, color));

    let cutout = Layer::default().with_blend_mode(Compose::DestOut.into());
    scene.push_layer(cutout, Affine::IDENTITY);
    scene.fill(FillDraw::new(&hole, Color::BLACK));
    scene.pop_layer();

    scene.pop_layer();
}
