from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime

# إنشاء قاعدة بيانات SQLite
DATABASE_URL = "sqlite:///./patients_history.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# تعريف جدول المرضى
class PatientRecord(Base):
    __tablename__ = "records"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, default="Unknown")
    age = Column(String, default="N/A")
    notes = Column(String, default="")
    prediction = Column(String)
    confidence = Column(Float)
    scan_date = Column(DateTime, default=datetime.utcnow)

# إنشاء الجدول في الملف
Base.metadata.create_all(bind=engine)