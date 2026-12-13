use vello_gpu::filter_effects::{Filter, FilterPrimitive};
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(40.0, 40.0, 240.0, 180.0);
    let flood = Filter::from_primitive(FilterPrimitive::Flood {
        color: Color::from_rgb8(95, 73, 235),
    });
    let layer = Layer::default().with_filter(flood).with_clip(rect);

    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(rect, Color::BLACK));
    scene.pop_layer();
}
