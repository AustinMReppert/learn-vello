use vello_gpu::filter_effects::{Filter, FilterPrimitive};
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(32.0, 32.0, 176.0, 144.0);
    let original = Color::from_rgb8(205, 198, 248);
    scene.fill(FillDraw::new(rect, original));

    let shift = Filter::from_primitive(FilterPrimitive::Offset { dx: 64.0, dy: 48.0 });
    let layer = Layer::default().with_filter(shift);
    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(rect, Color::from_rgb8(95, 73, 235)));
    scene.pop_layer();
}
