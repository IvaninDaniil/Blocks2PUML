FROM rust:1.85-slim
WORKDIR /app
COPY backend/Cargo.toml ./Cargo.toml
COPY backend/src ./src
RUN cargo build
EXPOSE 8080
CMD ["cargo", "run"]
