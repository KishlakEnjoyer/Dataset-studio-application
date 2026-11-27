import json

from dataset_studio.main import create_app

if __name__ == "__main__":
    print(json.dumps(create_app("schema-generation-placeholder-token").openapi()))
