from typing import List

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    model_path: str = "data/models/aec-bge-small-v1"
    viz_cache_path: str = "data/viz"
    device: str = "mps"
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: List[str] = ["http://localhost:5173"]

    class Config:
        env_file = ".env"


settings = Settings()
