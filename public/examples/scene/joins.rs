use vello_gpu::kurbo::{BezPath, Join, Stroke};
use vello_gpu::peniko::Color;
use vello_gpu::{Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let color = Color::from_rgb8(95, 73, 235);
    let joins = [
        (54.0, Join::Round),
        (136.0, Join::Bevel),
        (218.0, Join::Miter),
    ];

    for (x, join) in joins {
        let mut path = BezPath::new();
        path.move_to((x - 26.0, 176.0));
        path.line_to((x, 92.0));
        path.line_to((x + 26.0, 176.0));
        let stroke = Stroke::new(16.0).with_join(join).with_miter_limit(4.0);
        scene.stroke(StrokeDraw::new(&path, &stroke, color));
    }
}
