use std::fs;
use wasm_bindgen_cli_support::Bindgen;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut output = Bindgen::new()
        .input_path("/work/scene.wasm")
        .out_name("preview")
        .web(true)?
        .demangle(false)
        .remove_name_section(true)
        .generate_output()?;

    fs::write("/work/preview.js", output.js())?;
    fs::write("/work/preview_bg.wasm", output.wasm_mut().emit_wasm())?;
    Ok(())
}
