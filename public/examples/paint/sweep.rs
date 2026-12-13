use std::f32::consts::TAU;
use vello_gpu::kurbo::{Circle, Shape};
use vello_gpu::peniko::{Color, Gradient};
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let center = (136.0, 136.0);
    let path = Circle::new(center, 100.0).to_path(0.1);
    let violet = Color::from_rgb8(95, 73, 235);
    let teal = Color::from_rgb8(14, 189, 170);
    let gold = Color::from_rgb8(255, 201, 83);
    let coral = Color::from_rgb8(250, 84, 104);
    let gradient =
        Gradient::new_sweep(center, 0.0, TAU).with_stops([violet, teal, gold, coral, violet]);

    scene.fill(FillDraw::new(&path, &gradient));
}
