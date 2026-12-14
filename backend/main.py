from fastapi import FastAPI, File, UploadFile, Form, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
import uvicorn
import numpy as np
import tensorflow as tf
from tensorflow.keras.preprocessing import image
import shutil
import os
from sqlalchemy.orm import Session

from gradcam import make_gradcam_heatmap, save_and_display_gradcam
from database import SessionLocal, PatientRecord

# دالة لفتح وقفل الاتصال بالداتا بيز
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# تهيئة التطبيق
app = FastAPI(title="Kidney Cancer Detection API")

# السماح للـ Frontend (React) بالتواصل مع الـ Backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# أسماء الفئات بناءً على ترتيب التدريب
CLASSES = ['Cyst', 'Normal', 'Stone', 'Tumor']

# مكان حفظ الموديل المستقبلي
MODEL_PATH = "../ml/saved_models/best_kidney_model_finetuned.keras"
model = None

@app.on_event("startup")
def load_model():
    global model
    if os.path.exists(MODEL_PATH):
        model = tf.keras.models.load_model(MODEL_PATH)
        print("Model Loaded Successfully!")
    else:
        print("Waiting for model to be downloaded...")

@app.post("/predict/")
async def predict_image(
    file: UploadFile = File(...),
    name: str = Form(default="Unknown"),
    age: str = Form(default="N/A"),
    notes: str = Form(default=""),
    db: Session = Depends(get_db)
):
    try:
        # 1. حفظ الصورة المرفوعة مؤقتاً
        temp_file = f"temp_{file.filename}"
        with open(temp_file, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        if model is None:
            return JSONResponse({"error": "Model not loaded yet."}, status_code=500)

        # 2. تجهيز الصورة للموديل
        img = image.load_img(temp_file, target_size=(224, 224))
        img_array = image.img_to_array(img)
        img_array = np.expand_dims(img_array, axis=0)
        img_array = tf.keras.applications.resnet50.preprocess_input(img_array)

        # 3. التوقع (Prediction)
        predictions = model.predict(img_array)
        predicted_class_idx = np.argmax(predictions[0])
        confidence = float(predictions[0][predicted_class_idx]) * 100
        predicted_class = CLASSES[predicted_class_idx]

        # 4. توليد التفسير الطبي (Grad-CAM)
        cam_output_path = f"gradcam_{file.filename}"
        heatmap = make_gradcam_heatmap(img_array, model)
        save_and_display_gradcam(temp_file, heatmap, cam_path=cam_output_path)

        # 5. تنظيف الملف المؤقت
        os.remove(temp_file)

        # 6. حفظ بيانات المريض في قاعدة البيانات
        new_record = PatientRecord(
            name=name,
            age=age,
            notes=notes,
            prediction=predicted_class,
            confidence=round(confidence, 2)
        )
        db.add(new_record)
        db.commit()
        db.refresh(new_record)

        return {
            "prediction": predicted_class,
            "confidence": round(confidence, 2),
            "gradcam_image_url": f"/gradcam/{cam_output_path}",
            "record_id": new_record.id
        }
        
    except Exception as e:
        return JSONResponse({"error": str(e)}, status_code=500)

@app.get("/gradcam/{image_name}")
async def get_gradcam_image(image_name: str):
    return FileResponse(image_name)
@app.get("/patients/")
async def get_all_patients(db: Session = Depends(get_db)):
    records = db.query(PatientRecord).all()
    return records
if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)