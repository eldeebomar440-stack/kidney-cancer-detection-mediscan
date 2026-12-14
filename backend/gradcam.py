import tensorflow as tf
import numpy as np
import cv2

def make_gradcam_heatmap(img_array, model, last_conv_layer_name="conv5_block3_out", pred_index=None):
    # 1. نستخرج الموديل الأساسي (ResNet50)
    base_model = model.get_layer('resnet50')
    
    # 2. نعمل موديل فرعي
    grad_model = tf.keras.models.Model(
        inputs=base_model.inputs,
        outputs=[base_model.get_layer(last_conv_layer_name).output, base_model.output]
    )
    
    with tf.GradientTape() as tape:
        last_conv_layer_output, x = grad_model(img_array)
        
        apply_layers = False
        for layer in model.layers:
            if layer.name == 'resnet50':
                apply_layers = True
                continue
            if apply_layers:
                x = layer(x)
                
        preds = x
        if pred_index is None:
            pred_index = tf.argmax(preds[0])
        class_channel = preds[:, pred_index]

    # 3. حساب التدرجات
    grads = tape.gradient(class_channel, last_conv_layer_output)
    pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
    
    last_conv_layer_output = last_conv_layer_output[0]
    heatmap = last_conv_layer_output @ pooled_grads[..., tf.newaxis]
    heatmap = tf.squeeze(heatmap)
    heatmap = tf.maximum(heatmap, 0) / tf.math.reduce_max(heatmap)
    
    return heatmap.numpy()


def save_and_display_gradcam(img_path, heatmap, cam_path="cam.jpg", alpha=0.4):
    """
    دالة لدمج الخريطة الحرارية مع الصورة الأصلية وحفظها
    """
    # قراءة الصورة الأصلية
    img = cv2.imread(img_path)
    
    # تكبير الخريطة الحرارية لتطابق أبعاد الصورة
    heatmap = cv2.resize(heatmap, (img.shape[1], img.shape[0]))
    
    # تحويل القيم لمقياس الألوان
    heatmap = np.uint8(255 * heatmap)
    heatmap = cv2.applyColorMap(heatmap, cv2.COLORMAP_JET)
    
    # دمج الصورتين بنسبة الشفافية (alpha)
    superimposed_img = heatmap * alpha + img
    
    # حفظ الصورة النهائية
    cv2.imwrite(cam_path, superimposed_img)
    
    return cam_path