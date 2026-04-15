import uploadOnCloudinary from '@/lib/cloudinary';
import connectDB from '@/lib/db';
import SiteSetting from '@/models/siteSetting.model';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as Blob;

    if (!file) {
      return Response.json({ error: 'No file provided' }, { status: 400 });
    }

    const url = await uploadOnCloudinary(file);

    if (!url) {
      return Response.json({ error: 'Upload failed' }, { status: 500 });
    }

    // Save the URL to the database
    await connectDB();
    await SiteSetting.findOneAndUpdate(
      { key: 'backgroundImageUrl' },
      { value: url },
      { upsert: true, new: true }
    );

    return Response.json({ url });
  } catch (error) {
    console.error('Upload error:', error);
    return Response.json({ error: 'Upload failed' }, { status: 500 });
  }
}

// DELETE — remove the background image (revert to default gradient)
export async function DELETE() {
  try {
    await connectDB();
    await SiteSetting.findOneAndUpdate(
      { key: 'backgroundImageUrl' },
      { value: null },
      { upsert: true }
    );

    return Response.json({ success: true });
  } catch (error) {
    console.error('Delete error:', error);
    return Response.json({ error: 'Failed to remove background' }, { status: 500 });
  }
}
