use orchestrator::coordinator::{self, WithOutput};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CompileRequest {
    pub code: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CompileResponse {
    pub revision: String,
    pub success: bool,
    pub exit_detail: String,
    pub code: String,
    pub stdout: String,
    pub stderr: String,
}

impl CompileResponse {
    pub fn from_worker(other: WithOutput<coordinator::CompileResponse>, revision: String) -> Self {
        let WithOutput {
            response,
            stdout,
            stderr,
        } = other;
        let coordinator::CompileResponse {
            success,
            exit_detail,
            code,
        } = response;
        Self {
            revision,
            success,
            exit_detail,
            code,
            stdout,
            stderr,
        }
    }
}
