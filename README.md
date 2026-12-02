# OmniHUD Studio — ม็อดจัดตำแหน่งปุ่ม, HUD, ธีมทั้งเกม & เพลง YouTube

**OmniHUD Studio** คือม็อดและ Add-On แบบ **All-In-One (รวม 6 ธีมในไฟล์เดียวทุกเวอร์ชัน)** สำหรับ **Minecraft Java Edition (`1.20.1` – `26.3 Latest`)** และ **Minecraft Bedrock Edition (`1.20.0` – `26.x Latest`)** ใช้งานได้ทั้ง **คอมพิวเตอร์ (PC)** และ **มือถือ (Android / iOS / PojavLauncher / Zalith / Fold Craft)**

---

## 📦 รายชื่อไฟล์ทั้งหมด (รวม 6 ธีมในไฟล์เดียวทุกตัว)

### 📱💻 ฝั่ง Minecraft Bedrock Edition (`1.20.0` – `26.x+`)
| ชื่อไฟล์ | ใช้กับอะไร | ความสามารถ |
| :--- | :--- | :--- |
| [OmniHUD-Bedrock-AllInOne.mcaddon](file:///D:/Modminecraft-bedrock-Java/dist/bedrock/OmniHUD-Bedrock-AllInOne.mcaddon) | **เล่นคนเดียว / World / Realms** (มือถือ + คอม) | **ตัวเต็ม (RP + BP)**: รวม 6 ธีม, เมนูปรับตำแหน่ง HUD, ไอเทม `⚙ ตั้งค่า OmniHUD` และเมนูเพลง YouTube / เพลงในเกม |
| [OmniHUD-Bedrock-GlobalPack.mcpack](file:///D:/Modminecraft-bedrock-Java/dist/bedrock/OmniHUD-Bedrock-GlobalPack.mcpack) | **เข้าเล่นเซิร์ฟเวอร์ภายนอก** (มือถือ + คอม) | **Global Resource Pack**: ใส่ใน `Global Resources` กดปุ่ม `⚙` เพื่อเลือก 6 ธีม + ระยะ HUD |

### ☕📱 ฝั่ง Minecraft Java Edition (PC & มือถือ PojavLauncher / Zalith / Fold Craft)
เลือก **1 ไฟล์** ให้ตรงกับ Mod Loader และเวอร์ชันเกม แล้วนำไปใส่ในโฟลเดอร์ `mods` (ทุกไฟล์รวม **6 ธีม + ตัวจัดตำแหน่งปุ่ม & HUD + เครื่องเล่นเพลง YouTube เต็มเพลง** ในไฟล์เดียว ไม่ต้องลง Fabric API เพิ่ม):

| ชื่อไฟล์ | เวอร์ชัน & Loader ที่รองรับ |
| :--- | :--- |
| [OmniHUD-Fabric-26.x-Latest.jar](file:///D:/Modminecraft-bedrock-Java/dist/java/OmniHUD-Fabric-26.x-Latest.jar) | **Fabric / Quilt `26.1` – `26.3+` (เวอร์ชันล่าสุด)** |
| [OmniHUD-Fabric-Quilt-1.21.x.jar](file:///D:/Modminecraft-bedrock-Java/dist/java/OmniHUD-Fabric-Quilt-1.21.x.jar) | **Fabric / Quilt `1.21` – `1.21.4`** |
| [OmniHUD-Forge-1.21.x.jar](file:///D:/Modminecraft-bedrock-Java/dist/java/OmniHUD-Forge-1.21.x.jar) | **Forge `1.21.1`** |
| [OmniHUD-NeoForge-1.21.x.jar](file:///D:/Modminecraft-bedrock-Java/dist/java/OmniHUD-NeoForge-1.21.x.jar) | **NeoForge `1.21.1`** |
| [OmniHUD-Fabric-Quilt-1.20.x.jar](file:///D:/Modminecraft-bedrock-Java/dist/java/OmniHUD-Fabric-Quilt-1.20.x.jar) | **Fabric / Quilt `1.20.1` – `1.20.4`** |
| [OmniHUD-Forge-1.20.1.jar](file:///D:/Modminecraft-bedrock-Java/dist/java/OmniHUD-Forge-1.20.1.jar) | **Forge `1.20.1`** |

---

## ✨ ฟีเจอร์หลัก

1. **🎯 เมนูแท็บสไตล์ Iris Shaders / Sodium & ปรับตำแหน่ง HUD ตามใจชอบ**:
   * เปิดตั้งค่าได้จาก **`Options → Video Settings → OmniHUD...`**, หน้า Pause/Title, ปุ่ม **`[HUD]`** มุมบนกระเป๋า, หรือกดปุ่ม **`H`**
   * สลับภาษา **`ไทย / EN`** ได้ทันที และกด **`ESC`** ปิดหน้าต่างได้ใน 1 ครั้ง
   * ลากวาง Hotbar, หัวใจ, เกราะ, อาหาร, EXP, เป้าเล็ง, แถบเพลง และปุ่มแอคชั่นเสมือนได้อิสระ ปรับขนาด `50%–250%` ความโปร่งใส `15%–100%`
2. **🎨 6 ธีมทั้งเกมในไฟล์เดียว + ไม่มีกระตุก (0 FPS Drop)**:
   * **Neon Strike**, **Obsidian Glass**, **Crimson Blaze**, **Royal Gold**, **Sakura Blossom**, **Vanilla Classic**
   * เปลี่ยนเท็กซ์เจอร์จริงทั้ง **Hotbar, ช่องเก็บของ, โต๊ะคราฟต์, กล่อง, เตาเผา, ทั่งตีเหล็ก และปุ่มกดทุกหน้าจอ** แบบ O(1) ไม่กิน FPS
3. **🎵 ระบบเปิดเพลง YouTube เต็มเพลง**:
   * **Java:** เข้าแท็บ **เพลง YouTube** ในหน้า OmniHUD Studio วางลิงก์ YouTube แล้วเปิดสตรีมเต็มเพลงผ่าน OpenAL ในเกมได้ทันที
   * **Bedrock:** ใช้เมนูเพลงในไอเทม `[OmniHUD]` ร่วมกับหน้าเว็บ Companion หรือสร้างแพ็กเพลง `.mcpack` ส่วนตัว
