use std::f64::consts::TAU;
use vello_gpu::kurbo::{Ellipse, Rect, Shape, Stroke};
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, Scene, StrokeDraw};

pub fn draw(scene: &mut Scene) {
    let w = f64::from(scene.width());
    let h = f64::from(scene.height());
    let (cx, cy) = (w / 2.0, h / 2.0);
    let radius = w.min(h) * 0.42;

    let night = Color::from_rgb8(14, 15, 37);
    scene.fill(FillDraw::new(Rect::new(0.0, 0.0, w, h), night));

    let start = (cx - radius, cy - radius);
    let end = (cx + radius, cy + radius);
    let colors = [
        Color::from_rgb8(63, 255, 214),
        Color::from_rgb8(83, 156, 255),
        Color::from_rgb8(179, 102, 255),
        Color::from_rgb8(255, 117, 154),
    ];
    let paint = Gradient::new_linear(start, end).with_stops(colors);
    let stroke = Stroke::new(radius * 0.009);

    let rings = 48;
    for i in 0..rings {
        let angle = TAU * i as f64 / rings as f64;
        let x = cx + radius * 0.62 * angle.cos();
        let y = cy + radius * 0.62 * angle.sin();
        let radii = (radius * 0.44, radius * 0.18);
        let ring = Ellipse::new((x, y), radii, angle + 0.7);
        let path = ring.to_path(0.1);
        scene.stroke(StrokeDraw::new(&path, &stroke, &paint));
    }
}
