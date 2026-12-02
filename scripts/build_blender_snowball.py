import json
import math
import os
import struct
import zlib
import bpy
import bmesh

OUT_DIR = r"D:\Modminecraft-bedrock-Java\assets-3d\snowball"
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
    # 16x16 Snowball 3D surface UV texture (clean icy pixel shading)
    tex3d = bytearray(16 * 16 * 4)
    palette = [
        (255, 255, 255, 255),
        (242, 248, 255, 255),
        (222, 236, 252, 255),
        (194, 219, 244, 255),
        (164, 198, 232, 255),
    ]
    for y in range(16):
        for x in range(16):
            dist = ((x - 5.5) ** 2 + (y - 5.5) ** 2) ** 0.5
            noise = ((x * 7 + y * 13) ^ (x * 3)) & 3
            idx = 0 if dist < 3.5 else (1 if dist < 6.5 else (2 if dist < 9.5 else 3))
            if noise == 0 and idx < 4:
                idx += 1
            col = palette[idx]
            i = (y * 16 + x) * 4
            tex3d[i : i + 4] = bytes(col)
    write_png_rgba(os.path.join(OUT_DIR, "snowball_3d_tex.png"), 16, 16, tex3d)

    # 16x16 Crisp 2D Snowball inventory icon (so inventory slot looks like a Snowball!)
    icon = bytearray(16 * 16 * 4)
    for y in range(16):
        for x in range(16):
            dx = x - 7.5
            dy = y - 7.5
            d = (dx * dx + dy * dy) ** 0.5
            i = (y * 16 + x) * 4
            if d > 6.45:
                continue
            elif d > 5.45:
                col = (118, 152, 196, 255)
            else:
                light = (x - 5.5) * 0.7 + (y - 5.2) * 0.9
                if light < -1.0:
                    col = (255, 255, 255, 255)
                elif light < 2.2:
                    col = (238, 247, 255, 255)
                elif light < 5.0:
                    col = (210, 230, 250, 255)
                else:
                    col = (172, 203, 236, 255)
            icon[i : i + 4] = bytes(col)
    write_png_rgba(os.path.join(OUT_DIR, "snowball_icon_16.png"), 16, 16, icon)


def build_blender_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    # Minecraft 1/16 block units -> Blender units centered at origin
    # 7-cube voxel sphere: core 6x6x6 + 6 caps (4x4x1 on each face)
    cubes_mc = [
        (5, 5, 5, 11, 11, 11),
        (6, 6, 4, 10, 10, 5),
        (6, 6, 11, 10, 10, 12),
        (6, 4, 6, 10, 5, 10),
        (6, 11, 6, 10, 12, 10),
        (4, 6, 6, 5, 10, 10),
        (11, 6, 6, 12, 10, 10),
    ]

    mesh = bpy.data.meshes.new("Snowball3D_Mesh")
    obj = bpy.data.objects.new("Snowball3D", mesh)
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
        verts = ret["verts"]
        for v in verts:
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

    # Load texture image & bind Principled BSDF (lookup by node.type, never node name)
    tex_path = os.path.join(OUT_DIR, "snowball_3d_tex.png")
    img = bpy.data.images.load(tex_path)
    mat = bpy.data.materials.new(name="Snowball3D_Mat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    tex_node.interpolation = "Closest"
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.append(mat)

    # Light & Orthographic Camera
    light_data = bpy.data.lights.new(name="Sun", type="SUN")
    light_data.energy = 3.2
    light_obj = bpy.data.objects.new(name="Sun", object_data=light_data)
    light_obj.rotation_euler = (math.radians(45), math.radians(20), math.radians(35))
    scene.collection.objects.link(light_obj)

    cam_data = bpy.data.cameras.new(name="Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 0.72
    cam_obj = bpy.data.objects.new(name="Cam", object_data=cam_data)
    cam_obj.location = (0.7, -0.7, 0.55)
    direction = -cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # Configure transparent render cleanly
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    for candidate in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"):
        if candidate in engines:
            try:
                scene.render.engine = candidate
                break
            except Exception:
                pass
    scene.render.film_transparent = True
    scene.render.resolution_x = 128
    scene.render.resolution_y = 128
    formats = [f.identifier for f in bpy.types.ImageFormatSettings.bl_rna.properties["file_format"].enum_items]
    if "PNG" in formats:
        scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(OUT_DIR, "snowball_blender_render.png")

    blend_path = os.path.join(OUT_DIR, "snowball.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    try:
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_DIR, "snowball.glb"), export_format="GLB")
    except Exception as e:
        print("GLB export skipped:", e)

    # Export Java 3D Item Model JSON (exact 7-cube voxel geometry built above)
    java_elements = []
    for (x1, y1, z1, x2, y2, z2) in cubes_mc:
        java_elements.append({
            "from": [x1, y1, z1],
            "to": [x2, y2, z2],
            "faces": {
                "north": {"uv": [2, 2, 14, 14], "texture": "#0"},
                "east": {"uv": [2, 2, 14, 14], "texture": "#0"},
                "south": {"uv": [2, 2, 14, 14], "texture": "#0"},
                "west": {"uv": [2, 2, 14, 14], "texture": "#0"},
                "up": {"uv": [1, 1, 13, 13], "texture": "#0"},
                "down": {"uv": [3, 3, 15, 15], "texture": "#0"},
            },
        })

    java_model = {
        "credit": "OmniHUD Blender 5.3 Voxel Snowball 3D",
        "gui_light": "front",
        "textures": {
            "0": "omnihud:item/snowball_3d",
            "particle": "omnihud:item/snowball_3d",
        },
        "elements": java_elements,
        "display": {
            "thirdperson_righthand": {"rotation": [12, 35, 0], "translation": [0, 2.2, 0.5], "scale": [0.95, 0.95, 0.95]},
            "thirdperson_lefthand": {"rotation": [12, 35, 0], "translation": [0, 2.2, 0.5], "scale": [0.95, 0.95, 0.95]},
            "firstperson_righthand": {"rotation": [10, 45, 0], "translation": [0.5, 2.8, 0.5], "scale": [1.05, 1.05, 1.05]},
            "firstperson_lefthand": {"rotation": [10, 45, 0], "translation": [0.5, 2.8, 0.5], "scale": [1.05, 1.05, 1.05]},
            "ground": {"translation": [0, 2.0, 0], "scale": [0.85, 0.85, 0.85]},
            "gui": {"rotation": [22, 38, 0], "translation": [0, 0, 0], "scale": [1.55, 1.55, 1.55]},
            "fixed": {"rotation": [0, 180, 0], "scale": [1.4, 1.4, 1.4]},
        },
    }
    with open(os.path.join(OUT_DIR, "java_snowball_3d.json"), "w", encoding="utf-8") as f:
        json.dump(java_model, f, indent=2)

    # Export Bedrock 3D Geometry (.geo.json) matching the exact 7-cube voxel sphere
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
                    "identifier": "geometry.omnihud_snowball",
                    "texture_width": 16,
                    "texture_height": 16,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 2,
                    "visible_bounds_offset": [0, 0.25, 0],
                },
                "bones": [
                    {
                        "name": "snowball",
                        "binding": "q.item_slot_to_bone_name(c.item_slot)",
                        "pivot": [0, 0, 0],
                        "cubes": bedrock_cubes,
                    }
                ],
            }
        ],
    }
    with open(os.path.join(OUT_DIR, "bedrock_snowball.geo.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_geo, f, indent=2)

    bedrock_anim = {
        "format_version": "1.10.0",
        "animations": {
            "animation.omnihud_snowball.hold": {
                "loop": True,
                "bones": {
                    "snowball": {
                        "position": [
                            "c.is_first_person ? 2.8 : 0.0",
                            "c.is_first_person ? 24.5 + math.sin(q.life_time * 180.0) * 0.35 : 22.0",
                            "c.is_first_person ? -2.2 : 0.0",
                        ],
                        "rotation": [
                            "c.is_first_person ? 15.0 : 0.0",
                            "c.is_first_person ? 25.0 + math.sin(q.life_time * 120.0) * 4.0 : 0.0",
                            "c.is_first_person ? -8.0 : 0.0",
                        ],
                    }
                },
            }
        },
    }
    with open(os.path.join(OUT_DIR, "bedrock_snowball.animation.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_anim, f, indent=2)

    bedrock_attachable = {
        "format_version": "1.10.0",
        "minecraft:attachable": {
            "description": {
                "identifier": "minecraft:snowball",
                "materials": {
                    "default": "entity_alphatest",
                    "enchanted": "entity_alphatest_glint",
                },
                "textures": {
                    "default": "textures/entity/snowball_3d",
                    "enchanted": "textures/misc/enchanted_item_glint",
                },
                "geometry": {
                    "default": "geometry.omnihud_snowball",
                },
                "animations": {
                    "hold": "animation.omnihud_snowball.hold",
                },
                "scripts": {
                    "animate": ["hold"],
                },
                "render_controllers": ["controller.render.default"],
            }
        },
    }
    with open(os.path.join(OUT_DIR, "bedrock_snowball.attachable.json"), "w", encoding="utf-8") as f:
        json.dump(bedrock_attachable, f, indent=2)

    print("BLENDER 5.3 3D SNOWBALL BUILD COMPLETE:", blend_path)


build_textures()
build_blender_scene()
