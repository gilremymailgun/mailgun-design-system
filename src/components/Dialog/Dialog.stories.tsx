import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from '../Button/Button';
import { Dialog } from './Dialog';

const meta: Meta<typeof Dialog> = { title: 'Components/Dialog', component: Dialog, tags: ['autodocs'], parameters: { layout: 'centered' } };
export default meta;
type Story = StoryObj<typeof Dialog>;

const Demo = () => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button hierarchy="secondary" onClick={() => setOpen(true)}>Open dialog</Button>
      {open && (
        <Dialog
          title="Are you sure?"
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button hierarchy="tertiary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button hierarchy="destructive" onClick={() => setOpen(false)}>Delete</Button>
            </>
          }
        >
          <p style={{ margin: 0 }}>Are you sure you want to delete your <strong>"Sending rate"</strong> alert?</p>
        </Dialog>
      )}
    </>
  );
};

export const Confirm: Story = { args: { title: '', children: null, actions: null, onClose: () => {} }, render: () => <Demo /> };
