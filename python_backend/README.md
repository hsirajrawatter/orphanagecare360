
# OrphanCare 360: Offline AI Implementation Guide

This directory outlines the Python scripts required to implement the actual offline AI models for the production backend.

## 1. Face Recognition (attendance/ai_logic.py)
Uses OpenCV's LBPH (Local Binary Patterns Histograms).
```python
import cv2
import os
import numpy as np

def train_model(data_path):
    recognizer = cv2.face.LBPHFaceRecognizer_create()
    detector = cv2.CascadeClassifier("haarcascade_frontalface_default.xml")
    # ... logic to read images and labels
    recognizer.train(faces, np.array(ids))
    recognizer.save('trained_model.yml')

def recognize_face(image):
    recognizer = cv2.face.LBPHFaceRecognizer_create()
    recognizer.read('trained_model.yml')
    # ... logic to predict and return label + confidence
```

## 2. Resource Prediction (resources/forecasting.py)
Uses Linear Regression from Scikit-learn.
```python
from sklearn.linear_model import LinearRegression
import numpy as np

def predict_shortage(daily_usage_history):
    model = LinearRegression()
    # X: days, y: stock level
    model.fit(X, y)
    # Predict X where y = 0
    return predicted_days
```

## 3. Fraud Detection (donations/security.py)
Uses Isolation Forest to detect anomalies in donation patterns.
```python
from sklearn.ensemble import IsolationForest

def detect_donation_fraud(donation_data):
    clf = IsolationForest(contamination=0.01)
    # Predict -1 for outliers
    flags = clf.fit_predict(donation_data)
    return flags
```

## 4. Behavior Sentiment (children/analysis.py)
Uses TextBlob for offline NLP sentiment analysis.
```python
from textblob import TextBlob

def analyze_sentiment(note):
    analysis = TextBlob(note)
    return analysis.sentiment.polarity # -1 to 1
```
