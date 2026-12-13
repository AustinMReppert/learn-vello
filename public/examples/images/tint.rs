use std::sync::Arc;
use vello_gpu::kurbo::{Affine, Rect};
use vello_gpu::peniko::{Color, ImageQuality, ImageSampler};
use vello_gpu::{FillDraw, Image, ImageBrush, ImageSource, Paint, Pixmap, Scene, Tint, TintMode};

pub fn draw(scene: &mut Scene) {
    let mut pixels = Pixmap::new(4, 1);
    pixels
        .data_as_u8_slice_mut()
        .copy_from_slice(&[0, 0, 0, 64, 0, 0, 0, 128, 0, 0, 0, 192, 0, 0, 0, 255]);
    let image = Image {
        image: ImageSource::Pixmap(Arc::new(pixels)),
        sampler: ImageSampler::new().with_quality(ImageQuality::Low),
    };
    let tint = Tint {
        color: Color::from_rgb8(95, 73, 235),
        mode: TintMode::AlphaMask,
    };
    let brush = ImageBrush {
        image,
        tint: Some(tint),
    };

    let rect = Rect::new(40.0, 40.0, 240.0, 90.0);
    let transform = Affine::translate((40.0, 40.0)) * Affine::scale(50.0);
    let paint = Paint::new_image(brush).with_transform(transform);
    scene.fill(FillDraw::new(rect, &paint));
}
