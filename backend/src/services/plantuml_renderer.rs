pub async fn render_bytes(
    plantuml_server_url: &str,
    format: &str,
    plantuml: String,
) -> Result<Vec<u8>, String> {
    let client = reqwest::Client::new();
    let response = client
        .post(format!("{}/{format}", plantuml_server_url))
        .header("Content-Type", "text/plain; charset=utf-8")
        .body(plantuml)
        .send()
        .await
        .map_err(|error| error.to_string())?;

    let status = response.status();
    let bytes = response.bytes().await.map_err(|error| error.to_string())?;
    if !status.is_success() {
        return Err(String::from_utf8_lossy(&bytes).into_owned());
    }

    Ok(bytes.to_vec())
}
