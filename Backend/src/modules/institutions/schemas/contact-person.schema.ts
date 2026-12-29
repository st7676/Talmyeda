import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** The institution's contact person, shown in the UI's details popup. */
@Schema({ _id: false })
export class ContactPerson {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  role?: string;

  @Prop({ trim: true })
  phone?: string;

  @Prop({ trim: true })
  email?: string;
}

export const ContactPersonSchema = SchemaFactory.createForClass(ContactPerson);
