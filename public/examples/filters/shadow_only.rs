use vello_gpu::filter_effects::{EdgeMode, Filter, FilterPrimitive};
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Layer, Scene};

pub fn draw(scene: &mut Scene) {
    let shadow = Filter::from_primitive(FilterPrimitive::DropShadowOnly {
        dx: 8.0,
        dy: 16.0,
        std_deviation: 8.0,
        color: Color::from_rgba8(36, 20, 92, 160),
        edge_mode: EdgeMode::None,
    });

    let layer = Layer::default().with_filter(shadow);
    let rect = Rect::new(40.0, 40.0, 224.0, 168.0);
    scene.push_layer(layer, Affine::IDENTITY);
    scene.fill(FillDraw::new(rect, Color::from_rgb8(95, 73, 235)));
    scene.pop_layer();
}
