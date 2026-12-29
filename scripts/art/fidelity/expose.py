sc.render.resolution_x = int(os.getenv("WIDTH", 832))
sc.render.resolution_y = sc.render.resolution_x * 9 // 16
sc.cycles.samples = int(os.getenv("SPP", 5))
sc.render.filepath = str(D / (os.getenv("SHOT", "look") + ".exr"))
sc.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
sc.render.image_settings.color_depth = "32"
sc.view_layers[0].cycles.denoising_store_passes = True
b.ops.render.render(write_still=True)
