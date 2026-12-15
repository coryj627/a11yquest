// Independent reader actions for both revisions. The host checks the committed
// value before permitting cancelPitch. No selector or browser fallback here.
export async function openPitch(reader) {
  await reader.find('heading', 'From the Storm Journal');
  await reader.find('button', 'Pitch a storm story');
  await reader.activate();
  await reader.confirmDialog('Pitch a storm story');
}

export async function changeTopic(reader, topic) {
  const before = await reader.find('combobox', 'Topic');
  if (!before) reader.stop('Unknown starting topic');
  if (before === topic) reader.stop('The requested topic was already selected');

  await reader.activate();
  await reader.find('option', topic);
  await reader.activate();

  // Read the control again. Landing on the option alone proves no change.
  const after = await reader.find('combobox', 'Topic', 'previous');
  if (!after) reader.stop('Unknown topic after selection');
  return { before, after };
}

export async function cancelPitch(reader) {
  await reader.find('button', 'Cancel');
  await reader.activate();
}
