use std::sync::OnceLock;

use vello_gpu::{
    RenderSettings, ResetOptions, Resources, Scene, WebGlRenderOptions, WebGlRenderTarget,
    WebGlRenderer, WebGlTextureBindings, peniko::Color,
};
use wasm_bindgen::prelude::*;
use web_sys::HtmlCanvasElement;

// The WebGL renderer and its procedural macros are built once with the site.
// Only the scene and the short entry point need recompiling on edits.
pub type DrawScene = fn(&mut Scene, &mut Resources);
static DRAW: OnceLock<DrawScene> = OnceLock::new();

pub fn install(draw: DrawScene) {
    DRAW.set(draw).expect("scene already installed");
}

#[wasm_bindgen]
pub struct Preview {
    renderer: WebGlRenderer,
    resources: Resources,
    scene: Scene,
}

#[wasm_bindgen]
impl Preview {
    #[wasm_bindgen(constructor)]
    pub fn new(canvas: &HtmlCanvasElement) -> Result<Preview, JsError> {
        // A depth buffer is optional for 2D rendering and unavailable on some devices.
        let (renderer, resources) =
            WebGlRenderer::new_with(canvas, RenderSettings::default(), false)?;
        Ok(Self {
            renderer,
            resources,
            scene: Scene::new(canvas.width() as u16, canvas.height() as u16),
        })
    }

    pub fn draw(&mut self, width: u16, height: u16) -> Result<(), JsError> {
        self.build(width, height);
        self.render()
    }

    // Expose the two CPU stages separately for the optional performance panel.
    pub fn build(&mut self, width: u16, height: u16) {
        if (self.scene.width(), self.scene.height()) == (width, height) {
            self.scene.reset();
        } else {
            self.scene.reset_with(ResetOptions {
                size: Some((width, height)),
                ..Default::default()
            });
        }
        DRAW.get().expect("scene not installed")(&mut self.scene, &mut self.resources);
    }

    pub fn shader_ms(&self) -> f64 {
        self.renderer
            .shader_compilation_stats()
            .elapsed
            .as_secs_f64()
            * 1000.0
    }

    pub fn shader_count(&self) -> u32 {
        self.renderer.shader_compilation_stats().shader_count
    }

    pub fn render(&mut self) -> Result<(), JsError> {
        let mut options = WebGlRenderOptions::default();
        options.clear_color = Color::WHITE;
        self.renderer.render(
            &self.scene,
            &mut self.resources,
            WebGlRenderTarget::DrawingBuffer,
            &WebGlTextureBindings::new(),
            options,
        )?;
        Ok(())
    }
}
