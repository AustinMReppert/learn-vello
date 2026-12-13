use vello_gpu::kurbo::{Affine, Circle, Rect, Shape};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let clip = Circle::new((100.0, 100.0), 100.0).to_path(0.1);
    let layer = Layer::default().with_clip(&clip);
    let transform = Affine::translate((40.0, 32.0));

    let top = Rect::new(0.0, 0.0, 260.0, 132.0);
    let bottom = Rect::new(0.0, 132.0, 260.0, 264.0);
    scene.push_layer(layer, transform);
    scene.fill(FillDraw::new(top, Color::from_rgb8(95, 73, 235)));
    scene.fill(FillDraw::new(bottom, Color::from_rgb8(39, 168, 232)));
    scene.pop_layer();
}
