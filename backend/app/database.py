
import os
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI")

client = MongoClient(MONGO_URI)

db = client["TaskProDB"]

users_collection = db["users"]
tasks_collection = db["tasks"]
categories_collection = db["categories"]
