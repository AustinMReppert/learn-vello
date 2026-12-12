use vello_gpu::kurbo::{BezPath, Circle, Rect, Shape};
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let w = f64::from(scene.width());
    let h = f64::from(scene.height());

    let sky = Gradient::new_linear((0.0, 0.0), (0.0, h * 0.75)).with_stops([
        Color::from_rgb8(83, 68, 164),
        Color::from_rgb8(246, 116, 140),
        Color::from_rgb8(255, 201, 126),
    ]);
    scene.fill(FillDraw::new(Rect::new(0.0, 0.0, w, h), &sky));

    let sun = Circle::new((w * 0.63, h * 0.46), w.min(h) * 0.16);
    let sunlight = Color::from_rgb8(255, 241, 181);
    scene.fill(FillDraw::new(&sun.to_path(0.1), sunlight));

    // Each ridge is a cubic Bézier curve closed along the bottom.
    let hills = [
        (0.60, 0.30, 0.89, 0.42, [184, 80, 129]),
        (0.49, 0.86, 0.43, 0.65, [123, 64, 132]),
        (0.76, 0.51, 1.02, 0.53, [74, 49, 111]),
        (0.63, 1.03, 0.59, 0.85, [39, 34, 79]),
    ];
    for (left, a, b, right, [r, g, blue]) in hills {
        let mut path = BezPath::new();
        path.move_to((0.0, h * left));
        path.curve_to((0.35 * w, h * a), (0.65 * w, h * b), (w, h * right));
        path.line_to((w, h));
        path.line_to((0.0, h));
        path.close_path();
        scene.fill(FillDraw::new(&path, Color::from_rgb8(r, g, blue)));
    }
}
