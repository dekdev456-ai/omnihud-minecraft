import json
import math
import os
import shutil
import struct
import zlib
import bpy
import bmesh

OUT_DIR = r"D:\Modminecraft-bedrock-Java\assets-3d\bat"
os.makedirs(OUT_DIR, exist_ok=True)
PUBLIC_ICON = r"D:\Modminecraft-bedrock-Java\public\assets\bat-icon.png"


def write_png_rgba(path, width, height, pixels_rgba):
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    stride = width * 4
    raw = bytearray((stride + 1) * height)
    for y in range(height):
        raw[y * (stride + 1)] = 0
        raw[y * (stride + 1) + 1 : (y + 1) * (stride + 1)] = pixels_rgba[y * stride : (y + 1) * stride]
    idat = zlib.compress(bytes(raw), 9)
    with open(path, "wb") as f:
        f.write(sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b""))


def build_textures():
    # 16x16 Baseball Bat 3D UV Texture:
    # y=0..9: warm golden-ash wood grain
    # y=10..11: metallic steel/silver grip collar
    # y=12..15: dark charcoal cross-wrapped leather grip & pommel
    tex3d = bytearray(16 * 16 * 4)
    for y in range(16):
        for x in range(16):
            if y <= 9:
                if x <= 1 or x >= 14 or y == 0:
                    col = (138, 92, 46, 255)
                elif x in (4, 5, 6) and y % 3 != 0:
                    col = (235, 194, 134, 255)
                elif (x + y * 2) % 5 == 0:
                    col = (192, 140, 78, 255)
                else:
                    col = (214, 165, 102, 255)
            elif y <= 11:
                if x <= 2 or x >= 13:
                    col = (100, 116, 139, 255)
                else:
                    col = (203, 213, 225, 255)
            else:
                if (x + y) % 2 == 0:
                    col = (30, 41, 59, 255)
                elif (x - y) % 3 == 0:
                    col = (15, 23, 42, 255)
                else:
                    col = (51, 65, 85, 255)
            i = (y * 16 + x) * 4
            tex3d[i : i + 4] = bytes(col)
    write_png_rgba(os.path.join(OUT_DIR, "bat_3d_tex.png"), 16, 16, tex3d)

    # 16x16 Inventory/Hotbar Icon for bat (diagonal baseball bat from bottom-left to top-right)
    icon = bytearray(16 * 16 * 4)

    def set_px(px, py, rgba):
        if 0 <= px < 16 and 0 <= py < 16:
            idx = (py * 16 + px) * 4
            icon[idx : idx + 4] = bytes(rgba)

    outline = (66, 39, 18, 255)
    dark_grip_outline = (15, 23, 42, 255)
    grip_a = (30, 41, 59, 255)
    grip_b = (51, 65, 85, 255)
    collar = (203, 213, 225, 255)
    collar_dark = (100, 116, 139, 255)
    wood_hi = (235, 194, 134, 255)
    wood_mid = (214, 165, 102, 255)
    wood_shade = (176, 122, 62, 255)

    # Pommel knob bottom-left around (2, 13)
    for dx, dy in [(1, 13), (2, 14), (2, 12), (3, 13)]:
        set_px(dx, dy, dark_grip_outline)
    set_px(2, 13, grip_b)

    # Leather grip handle (3..6, 12..9)
    for step in range(4):
        gx = 3 + step
        gy = 12 - step
        set_px(gx - 1, gy, dark_grip_outline)
        set_px(gx, gy + 1, dark_grip_outline)
        set_px(gx + 1, gy, dark_grip_outline)
        set_px(gx, gy - 1, dark_grip_outline)
    for step in range(4):
        gx = 3 + step
        gy = 12 - step
        set_px(gx, gy, grip_a if step % 2 == 0 else grip_b)

    # Metallic collar around (7, 8)
    for dx, dy in [(6, 7), (8, 9)]:
        set_px(dx, dy, collar_dark)
    set_px(7, 8, collar)
    set_px(7, 7, collar)
    set_px(8, 8, collar_dark)

    # Heavy wooden barrel (8..13, 7..2) widening nicely toward tip
    barrel_coords = [
        (8, 7, 1),
        (9, 6, 1),
        (10, 5, 2),
        (11, 4, 2),
        (12, 3, 2),
        (13, 2, 1),
    ]
    # Outline pass around barrel
    for cx, cy, rad in barrel_coords:
        for oy in range(-rad - 1, rad + 2):
            for ox in range(-rad - 1, rad + 2):
                if abs(ox) + abs(oy) <= rad + 1:
                    set_px(cx + ox, cy + oy, outline)
    # Interior wood pass with top-left specular highlight
    for cx, cy, rad in barrel_coords:
        for oy in range(-rad, rad + 1):
            for ox in range(-rad, rad + 1):
                if abs(ox) + abs(oy) <= rad:
                    if ox + oy < 0:
                        c = wood_hi
                    elif ox + oy == 0:
                        c = wood_mid
                    else:
                        c = wood_shade
                    set_px(cx + ox, cy + oy, c)

    icon_path = os.path.join(OUT_DIR, "bat_icon_16.png")
    write_png_rgba(icon_path, 16, 16, icon)
    os.makedirs(os.path.dirname(PUBLIC_ICON), exist_ok=True)
    shutil.copyfile(icon_path, PUBLIC_ICON)


def build_blender_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    # 6-part 3D Baseball Bat mesh in [0..16] units along vertical Y shaft
    # (x1, y1, z1, x2, y2, z2, uv_y1, uv_y2)
    cubes_mc = [
        (6.5, 0.5, 6.5, 9.5, 1.5, 9.5, 12, 16),       # pommel knob
        (7.0, 1.5, 7.0, 9.0, 6.5, 9.0, 12, 16),       # wrapped leather grip
        (6.75, 6.5, 6.75, 9.25, 7.25, 9.25, 10, 12),  # metallic collar ring
        (6.5, 7.25, 6.5, 9.5, 10.25, 9.5, 0, 10),     # tapered ash neck
        (5.75, 10.25, 5.75, 10.25, 15.0, 10.25, 0, 10),  # heavy barrel
        (6.5, 15.0, 6.5, 9.5, 15.75, 9.5, 0, 10),     # rounded barrel cap
    ]

    mesh = bpy.data.meshes.new("Bat3D_Mesh")
    obj = bpy.data.objects.new("Bat3D", mesh)
    scene.collection.objects.link(obj)

    bm = bmesh.new()
    scale = 1.0 / 16.0
    for (x1, y1, z1, x2, y2, z2, _, _) in cubes_mc:
        cx = ((x1 + x2) * 0.5 - 8.0) * scale
        cy = ((z1 + z2) * 0.5 - 8.0) * scale
        cz = ((y1 + y2) * 0.5 - 8.0) * scale
        sx = (x2 - x1) * scale
        sy = (z2 - z1) * scale
        sz = (y2 - y1) * scale
        ret = bmesh.ops.create_cube(bm, size=1.0)
        for v in ret["verts"]:
            v.co.x = v.co.x * sx + cx
            v.co.y = v.co.y * sy + cy
            v.co.z = v.co.z * sz + cz

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for idx, loop in enumerate(face.loops):
            u = 1.0 if idx in (1, 2) else 0.0
            v = 1.0 if idx in (2, 3) else 0.0
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()

    tex_path = os.path.join(OUT_DIR, "bat_3d_tex.png")
    img = bpy.data.images.load(tex_path)
    mat = bpy.data.materials.new(name="Bat3D_Mat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    tex_node.interpolation = "Closest"
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.append(mat)

    light_data = bpy.data.lights.new(name="Sun", type="SUN")
    light_data.energy = 3.0
    light_obj = bpy.data.objects.new(name="Sun", object_data=light_data)
    light_obj.rotation_euler = (math.radians(40), math.radians(25), math.radians(30))
    scene.collection.objects.link(light_obj)

    cam_data = bpy.data.cameras.new(name="Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 1.15
    cam_obj = bpy.data.objects.new(name="Cam", object_data=cam_data)
    cam_obj.location = (0.9, -0.9, 0.6)
    cam_obj.rotation_euler = (-cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    blend_path = os.path.join(OUT_DIR, "bat.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    try:
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_DIR, "bat.glb"), export_format="GLB")
    except Exception as e:
        print("GLB export skipped:", e)

    java_elements = []
    for (x1, y1, z1, x2, y2, z2, uv_y1, uv_y2) in cubes_mc:
        java_elements.append({
            "from": [x1, y1, z1],
            "to": [x2, y2, z2],
            "faces": {
                "north": {"uv": [0, uv_y1, 16, uv_y2], "texture": "#0"},
                "east": {"uv": [0, uv_y1, 16, uv_y2], "texture": "#0"},
                "south": {"uv": [0, uv_y1, 16, uv_y2], "texture": "#0"},
                "west": {"uv": [0, uv_y1, 16, uv_y2], "texture": "#0"},
                "up": {"uv": [2, uv_y1, 14, uv_y2], "texture": "#0"},
                "down": {"uv": [2, uv_y1, 14, uv_y2], "texture": "#0"},
            },
        })

    java_model = {
        "credit": "OmniHUD Blender 5.3 bat 3D",
        "gui_light": "front",
        "textures": {
            "0": "omnihud:item/bat_3d",
            "particle": "omnihud:item/bat_3d",
        },
        "elements": java_elements,
        "display": {
            "thirdperson_righthand": {"rotation": [0, 0, 0], "translation": [0, 3.2, 0.5], "scale": [0.90, 1.05, 0.90]},
            "thirdperson_lefthand": {"rotation": [0, 0, 0], "translation": [0, 3.2, 0.5], "scale": [0.90, 1.05, 0.90]},
            "firstperson_righthand": {"rotation": [12, -20, 8], "translation": [1.1, 2.6, 0.8], "scale": [0.92, 1.05, 0.92]},
            "firstperson_lefthand": {"rotation": [12, 20, -8], "translation": [1.1, 2.6, 0.8], "scale": [0.92, 1.05, 0.92]},
            "ground": {"rotation": [0, 0, 45], "translation": [0, 2.5, 0], "scale": [0.75, 0.75, 0.75]},
            "gui": {"rotation": [20, 35, -42], "translation": [0, -0.2, 0], "scale": [0.94, 0.94, 0.94]},
            "fixed": {"rotation": [0, 0, 45], "scale": [1.0, 1.0, 1.0]},
        },
    }
    with open(os.path.join(OUT_DIR, "java_bat_3d.json"), "w", encoding="utf-8") as f:
        json.dump(java_model, f, indent=2)

    bedrock_cubes = []
    for (x1, y1, z1, x2, y2, z2, uv_y1, uv_y2) in cubes_mc:
        uv_face = {"uv": [0, uv_y1], "uv_size": [16, uv_y2 - uv_y1]}
        bedrock_cubes.append({
            "origin": [x1 - 8, y1 - 8, z1 - 8],
            "size": [x2 - x1, y2 - y1, z2 - z1],
            "uv": {
                "north": uv_face,
                "east": uv_face,
                "south": uv_face,
                "west": uv_face,
                "up": uv_face,
                "down": uv_face,
            },
        })

    bedrock_geo = {
        "format_version": "1.16.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.omnihud_bat",
                    "texture_width": 16,
                    "texture_height": 16,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 2,
                    "visible_bounds_offset": [0, 0.25, 0],
                },
                "bones": [
                    {
                        "name": "bat",
                        "binding": "q.item_slot_to_bone_name(c.item_slot)",
                        "pivot": [0, 0, 0],
                        "cubes": bedrock_cubes,
                    }
                ],
            }
        ],
    }
    with open(os.path.join(OUT_DIR, "bedrock_bat.geo.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_geo, f, indent=2)

    bedrock_anim = {
        "format_version": "1.10.0",
        "animations": {
            "animation.omnihud_bat.hold": {
                "loop": True,
                "bones": {
                    "bat": {
                        "position": [
                            "c.is_first_person ? 2.4 : 0.0",
                            "c.is_first_person ? 22.8 : 22.0",
                            "c.is_first_person ? -1.8 : 0.0",
                        ],
                        "rotation": [
                            "c.is_first_person ? -22.0 : 0.0",
                            "c.is_first_person ? 14.0 : 0.0",
                            "c.is_first_person ? -8.0 : 0.0",
                        ],
                    }
                },
            }
        },
    }
    with open(os.path.join(OUT_DIR, "bedrock_bat.animation.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_anim, f, indent=2)

    bedrock_attachable = {
        "format_version": "1.10.0",
        "minecraft:attachable": {
            "description": {
                "identifier": "omnihud:bat",
                "materials": {
                    "default": "entity_alphatest",
                    "enchanted": "entity_alphatest_glint",
                },
                "textures": {
                    "default": "textures/entity/bat_3d",
                    "enchanted": "textures/misc/enchanted_item_glint",
                },
                "geometry": {
                    "default": "geometry.omnihud_bat",
                },
                "animations": {
                    "hold": "animation.omnihud_bat.hold",
                },
                "scripts": {
                    "animate": ["hold"],
                },
                "render_controllers": ["controller.render.default"],
            }
        },
    }
    with open(os.path.join(OUT_DIR, "bedrock_bat.attachable.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_attachable, f, indent=2)

    print("BLENDER 5.3 3D BAT BUILD COMPLETE:", blend_path)


build_textures()
build_blender_scene()
