import json
import math
import os
import struct
import zlib
import bpy
import bmesh

OUT_DIR = r"D:\Modminecraft-bedrock-Java\assets-3d\radar"
os.makedirs(OUT_DIR, exist_ok=True)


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
    # 16x16 Tactical Radar 3D UV Texture (gunmetal housing + glowing cyan/emerald radar sweep + red armed LED)
    tex3d = bytearray(16 * 16 * 4)
    for y in range(16):
        for x in range(16):
            dx = x - 7.5
            dy = y - 7.5
            d = (dx * dx + dy * dy) ** 0.5
            if x <= 1 or x >= 14 or y <= 1 or y >= 14:
                col = (24, 30, 42, 255)
            elif x >= 11 and y <= 3:
                col = (239, 68, 68, 255)  # armed red LED
            elif d < 2.1:
                col = (56, 232, 168, 255)  # radar center ping
            elif abs(d - 4.5) < 0.7 or (abs(dx - dy) < 0.9 and dx >= 0 and dy >= 0):
                col = (34, 211, 238, 255)  # cyan radar sweep & ring
            elif (x % 4 == 0 or y % 4 == 0):
                col = (20, 62, 74, 255)
            else:
                col = (34, 44, 62, 255)
            i = (y * 16 + x) * 4
            tex3d[i : i + 4] = bytes(col)
    write_png_rgba(os.path.join(OUT_DIR, "radar_3d_tex.png"), 16, 16, tex3d)

    # 16x16 Inventory/Hotbar Icon for radarplayyer
    icon = bytearray(16 * 16 * 4)
    for y in range(16):
        for x in range(16):
            i = (y * 16 + x) * 4
            # Antenna tip
            if (x == 7 or x == 8) and 1 <= y <= 3:
                col = (239, 68, 68, 255) if y == 1 else (148, 163, 184, 255)
                icon[i : i + 4] = bytes(col)
                continue
            # Dish bar
            if 5 <= x <= 10 and y == 3:
                icon[i : i + 4] = bytes((203, 213, 225, 255))
                continue
            # Device body
            if 2 <= x <= 13 and 4 <= y <= 14:
                if x == 2 or x == 13 or y == 4 or y == 14:
                    col = (15, 23, 42, 255)
                elif 4 <= x <= 11 and 6 <= y <= 12:
                    dx = x - 7.5
                    dy = y - 9.0
                    d = (dx * dx + dy * dy) ** 0.5
                    if d < 1.3:
                        col = (74, 222, 128, 255)
                    elif abs(d - 3.0) < 0.75 or (x - 7 == y - 9 and x >= 7):
                        col = (34, 211, 238, 255)
                    else:
                        col = (14, 44, 58, 255)
                elif y == 13 and x in (4, 5):
                    col = (248, 113, 113, 255)
                else:
                    col = (51, 65, 85, 255)
                icon[i : i + 4] = bytes(col)
    write_png_rgba(os.path.join(OUT_DIR, "radar_icon_16.png"), 16, 16, icon)


def build_blender_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    # Minecraft 1/16 block units -> Blender units centered cleanly
    # 5-cube tactical radarplayyer device: body + screen + left/right grips + antenna mast + radar dish
    cubes_mc = [
        (4, 2, 6, 12, 10, 10),   # main housing
        (5, 4, 5, 11, 9, 6),     # front radar screen frame
        (3, 4, 7, 4, 8, 9),      # left grip
        (12, 4, 7, 13, 8, 9),    # right grip
        (7, 10, 7, 9, 13, 9),    # antenna mast
        (5, 13, 6, 11, 15, 10),  # top radar dish
    ]

    mesh = bpy.data.meshes.new("RadarPlayyer3D_Mesh")
    obj = bpy.data.objects.new("RadarPlayyer3D", mesh)
    scene.collection.objects.link(obj)

    bm = bmesh.new()
    scale = 1.0 / 16.0
    for (x1, y1, z1, x2, y2, z2) in cubes_mc:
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

    tex_path = os.path.join(OUT_DIR, "radar_3d_tex.png")
    img = bpy.data.images.load(tex_path)
    mat = bpy.data.materials.new(name="RadarPlayyer3D_Mat")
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
    cam_data.ortho_scale = 1.1
    cam_obj = bpy.data.objects.new(name="Cam", object_data=cam_data)
    cam_obj.location = (0.9, -0.9, 0.7)
    cam_obj.rotation_euler = (-cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    blend_path = os.path.join(OUT_DIR, "radarplayyer.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    try:
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_DIR, "radarplayyer.glb"), export_format="GLB")
    except Exception as e:
        print("GLB export skipped:", e)

    java_elements = []
    for (x1, y1, z1, x2, y2, z2) in cubes_mc:
        java_elements.append({
            "from": [x1, y1, z1],
            "to": [x2, y2, z2],
            "faces": {
                "north": {"uv": [0, 0, 16, 16], "texture": "#0"},
                "east": {"uv": [0, 0, 16, 16], "texture": "#0"},
                "south": {"uv": [0, 0, 16, 16], "texture": "#0"},
                "west": {"uv": [0, 0, 16, 16], "texture": "#0"},
                "up": {"uv": [2, 2, 14, 14], "texture": "#0"},
                "down": {"uv": [2, 2, 14, 14], "texture": "#0"},
            },
        })

    java_model = {
        "credit": "OmniHUD Blender 5.3 radarplayyer 3D",
        "gui_light": "front",
        "textures": {
            "0": "omnihud:item/radarplayyer_3d",
            "particle": "omnihud:item/radarplayyer_3d",
        },
        "elements": java_elements,
        "display": {
            "thirdperson_righthand": {"rotation": [12, 30, 0], "translation": [0, 2.0, 0.5], "scale": [0.75, 0.75, 0.75]},
            "thirdperson_lefthand": {"rotation": [12, 30, 0], "translation": [0, 2.0, 0.5], "scale": [0.75, 0.75, 0.75]},
            "firstperson_righthand": {"rotation": [8, 35, 0], "translation": [0.5, 2.2, 0.4], "scale": [0.85, 0.85, 0.85]},
            "firstperson_lefthand": {"rotation": [8, 35, 0], "translation": [0.5, 2.2, 0.4], "scale": [0.85, 0.85, 0.85]},
            "ground": {"translation": [0, 2.0, 0], "scale": [0.70, 0.70, 0.70]},
            "gui": {"rotation": [24, 38, 0], "translation": [0, -0.5, 0], "scale": [0.95, 0.95, 0.95]},
            "fixed": {"rotation": [0, 180, 0], "scale": [1.0, 1.0, 1.0]},
        },
    }
    with open(os.path.join(OUT_DIR, "java_radar_3d.json"), "w", encoding="utf-8") as f:
        json.dump(java_model, f, indent=2)

    bedrock_cubes = []
    for (x1, y1, z1, x2, y2, z2) in cubes_mc:
        bedrock_cubes.append({
            "origin": [x1 - 8, y1 - 8, z1 - 8],
            "size": [x2 - x1, y2 - y1, z2 - z1],
            "uv": [0, 0],
        })

    bedrock_geo = {
        "format_version": "1.16.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.omnihud_radarplayyer",
                    "texture_width": 16,
                    "texture_height": 16,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 2,
                    "visible_bounds_offset": [0, 0.25, 0],
                },
                "bones": [
                    {
                        "name": "radarplayyer",
                        "binding": "q.item_slot_to_bone_name(c.item_slot)",
                        "pivot": [0, 0, 0],
                        "cubes": bedrock_cubes,
                    }
                ],
            }
        ],
    }
    with open(os.path.join(OUT_DIR, "bedrock_radar.geo.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_geo, f, indent=2)

    bedrock_anim = {
        "format_version": "1.10.0",
        "animations": {
            "animation.omnihud_radarplayyer.hold": {
                "loop": True,
                "bones": {
                    "radarplayyer": {
                        "position": [
                            "c.is_first_person ? 2.6 : 0.0",
                            "c.is_first_person ? 23.8 + math.sin(q.life_time * 160.0) * 0.25 : 22.0",
                            "c.is_first_person ? -2.0 : 0.0",
                        ],
                        "rotation": [
                            "c.is_first_person ? 12.0 : 0.0",
                            "c.is_first_person ? 22.0 + math.sin(q.life_time * 100.0) * 3.0 : 0.0",
                            "c.is_first_person ? -6.0 : 0.0",
                        ],
                    }
                },
            }
        },
    }
    with open(os.path.join(OUT_DIR, "bedrock_radar.animation.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_anim, f, indent=2)

    bedrock_attachable = {
        "format_version": "1.10.0",
        "minecraft:attachable": {
            "description": {
                "identifier": "omnihud:radarplayyer",
                "materials": {
                    "default": "entity_alphatest",
                    "enchanted": "entity_alphatest_glint",
                },
                "textures": {
                    "default": "textures/entity/radar_3d",
                    "enchanted": "textures/misc/enchanted_item_glint",
                },
                "geometry": {
                    "default": "geometry.omnihud_radarplayyer",
                },
                "animations": {
                    "hold": "animation.omnihud_radarplayyer.hold",
                },
                "scripts": {
                    "animate": ["hold"],
                },
                "render_controllers": ["controller.render.default"],
            }
        },
    }
    with open(os.path.join(OUT_DIR, "bedrock_radar.attachable.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_attachable, f, indent=2)

    print("BLENDER 5.3 3D RADARPLAYYER BUILD COMPLETE:", blend_path)


build_textures()
build_blender_scene()
