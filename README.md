# Silicon Lab

Silicon Lab helps beginners connect the chip they draw to the behavior they see. Its lessons follow the Tiny Tapeout workshop from a single transistor to a circuit made of logic gates. A 3D view helps explain why some overlapping shapes make electrical contact while others stay insulated. The two-gate lab lets you trace a wire and see which signals change after each switch flip. [Tiny Tapeout workshop](https://tinytapeout.com/guides/workshop/)

## Open Silicon Lab

The GitHub Pages edition is prepared for [the public workshop](https://whksoup.github.io/silicon-lab/). Once published, anyone can open an exercise there. **Copy exercise link** shares its lesson ID. Learners keep their own boards and evidence in their browser. The launcher below also supports local scene review and the optional inverter tutor. See the [Pages release and rollback guide](docs/pages-release.md) for preview and publication.

On a new computer, clone this repository and install Python 3.9 or later. On Windows, open the [launchers folder](launchers/) and double-click **Wire Explainers.bat**, **SiliWiz Components.bat**, or **SiliWiz Inverter.bat**. The components and inverter prototypes run locally. The SiliWiz drawing activity opens the hosted editor. For development setup, a source map and test commands, see [AGENTS.md](AGENTS.md).

With Python 3.9 or later installed, double-click `Open Silicon Lab.cmd` on Windows or run `python server.py` from this folder. The browser opens **Wire Explainers**. On a fresh board, connect the switch output to the lamp input, then press the switch. Choose **Components introduction** in the module picker for the four-scene introduction.

Choose **Reveal answer** on a prediction card. After the board zoom, each action stops so you can inspect its result. Follow the captions inside the viewer, drag to rotate, or choose **Replay**. At the end of scene 2, switch between **Drawing** and **Finished silicon** to compare the same path. In scene 3, close the switch and compare the two resistor widths. In scene 4, connect the stack to the supply, trace **vss** into the silicon body, then open the SiliWiz starter and move its cross-section slider through the same pad.

Under **Layer notebook**, use **Scene notes** to save a comment or question. This review area sits to the right on wide screens and below the lesson on smaller screens. Check **Resolved** when you’re satisfied with the change, or uncheck it to reopen the item. Saved comments and their status stay with the project when you reopen the launcher.

## Try the inverter lesson

Choose **Inside an inverter** in the header to explore an N-channel MOSFET (NMOS) connected to a pull-up resistor. Its optional tutor uses a signed-in Codex CLI.

1. Start at **0 Low** in **3D model**. Rotate the device and toggle **Lift layers** to see the thin oxide between the gate and the silicon. With the transistor off, the resistor pulls the output up to 5 V.
2. Predict what will happen to the output as the gate voltage rises, then choose **Next step**. Switch to **Cross-section** and step forward to watch holes move away from the surface and electrons gather beneath the gate to form a conducting channel.
3. Select **1 High** and let the model settle. In **Circuit**, trace the path from the supply through the resistor and transistor to ground. The conducting transistor pulls the output close to 0 V. The seven animation steps slow down the switching mechanism for teaching. The voltage readout gives the settled result.

## Phase 1 · Draw a MOSFET in SiliWiz and see it in 3D

The planned lessons lead up to the inverter. A learner draws an N-channel transistor in the SiliWiz starter and uses a 3D example to interpret each addition. [Open the NMOS starter](https://app.siliwiz.com/?preset=nmosfet_start) · [Follow the MOSFET workshop](https://tinytapeout.com/guides/workshop/draw-a-mosfet-faster/)

1. **Identify the layers.** Start at the substrate contact already in the preset. Follow the connection from the metal on top, through the contact, to the doped silicon below. Find the same features in the top view and the cross-section.
2. **See what an overlap makes.** Draw the N-type diffusion region, then draw a polysilicon gate across it. From above, the shapes cross. In section, the source and drain sit on either side of the gate, and oxide separates the gate from the silicon underneath. Compare this crossing with the electrical connection at the substrate contact.
3. **Apply an input voltage.** With the source grounded and the drain at a positive voltage, raise the gate voltage. Connect the channel forming under the gate in 3D to the rise in drain current on the SiliWiz plot. Return to the inverter to explain why that same change makes its output fall.

## Phase 2 · Design logic circuits for Tiny Tapeout in Wokwi

Open [Wire Explainers](wire-explainers.html). Each workshop module shows a **Start diagram** and opens an editable board. On a new exercise the parts are laid out with their pins free. Wire them on the right, then use the switches, lamps and history to test the challenge. **Show a hint** reveals a clue in the left diagram. Some clues show a few connections. **Enlarge** opens a larger view with the same pins and labels.

Choose **Copy starter to sandbox** at any hint to make a fresh unwired board and keep your previous attempt. Compact latches and flip-flops keep the gates inside them. **Restart exercise** on a starter resets its signals using your wiring. For a working reference, choose **Open wired example** under **Starting circuit**. Choose **Next** to move on or use the module picker to revisit a board.

| Module | Observable result |
| --- | --- |
| Light a lamp | Connect two pins and flip the switch to light the lamp. |
| Try two inputs | Find which pair of switch values makes AND output 1. |
| Follow two gates | Change the intermediate AND output while OR keeps the lamp lit. |
| Same switches, different lamp | Save two runs ending at B = 1 and C = 0 with opposite lamp values. |
| Choose a signal | Flip A and B with S low and again with S high. Across all eight settings the lamp follows A or B according to S. Flip S alone while A and B differ to change the source. |
| Trace a feedback loop | Follow a change from Q through Q bar and back to Q. With both switches at 1, show that the same two NAND gates can hold either lamp lit. |
| Hold a bit | Write each value with Enable high. Close the latch and show that either bit survives a change at D. |
| Catch a rising edge | Save one bit when Clock goes from 0 to 1. Change D and see Q hold its saved value until the next rising edge. |
| Shift a bit | Move one high bit between two instances on successive rising edges. |
| Count four ticks | Start at zero. Read the Ones and Twos lamps after each tick and look for a pattern. |

Each exercise states its learning objective above the challenge. The checklist uses settled switch actions on the current wiring. When it passes, **Objective demonstrated** explains what the lamp or trace showed. The selector also records the observed lamp reading for each input combination, so a missing B path shows up in the S = 1 row.

Shift-click gates or drag a selection around them, then choose **Group as component** in the inspector. Name the component and its exposed pins. Its original connections keep driving the compact part, and its definition appears under **Add part** on every board. Each new instance has its own gate values. Pause a trace or choose a signal history row, select an instance and choose **Open instance** to read its internal signals at that moment. **Skip to result** settles a long trace immediately.

Use **+ New board** to start a blank circuit, then switch between named boards. Each board keeps its wiring, undo history, and simulation while you work on another. Switching away from a running board pauses its trace. Reloading the page restores the boards and their wiring when local storage is available. To return to the same boards across launcher sessions, use a fixed address such as the one served by `python server.py --port 8765`.

Choose a starting circuit and add switches, momentary pushbuttons, gates, and output lamps. Drag a filled output pin toward a hollow input pin, or start at the input and drag back to the output. A dashed wire follows the pointer and snaps to the route when a compatible pin highlights. Release to connect, drop on empty space to cancel, or click the two pins in sequence. One output can drive several inputs, including an earlier gate. Use **Select (V)** to drag parts, Shift-click to add to a selection, or drag a box around a group. **Hand (H)**, Space-drag, and right-drag pan the board. The mouse wheel zooms around the pointer. A trackpad supports two-finger panning and pinch zoom. **Fit** brings the circuit back into view. Select a gate to change its type or label. [Miro board navigation](https://help.miro.com/hc/en-us/articles/360017731053-Using-Miro-with-a-mouse-trackpad-or-touchscreen)

Press **Play** to trace the current inputs, pause the trace, or resume it. Pressing the colored 0 or 1 on a switch flips it and starts playback immediately. Hold and release the colored face of a momentary button to trace both changes. Use the white frame or its grip to select and move either component. Moving or renaming parts keeps the signals and history. Changing the wiring recalculates the circuit with the current inputs and starts a fresh history. The wires fill red for 0 and green for 1 as each change travels. **Gate activity** shows what each gate read and why its output changed or held. A dashed value with a question mark previews a possible change at a gate. The signal history records the actual values after each press, release, or flip. Adjust the speed, pause, or replay the last input. The editable Wokwi preset reproduces the puzzle’s four OR gates and the Q and !Q lamps. Select a gate to try a replacement. [Original Wokwi puzzle](https://wokwi.com/projects/346660796151890516)

In the chain or feedback module, open **Try it in Wokwi** for the two-gate [prepared diagram](diagram.json) and the Wokwi starter. Import an edited two-gate diagram onto a separate sandbox board. GDS layout exploration is a later workshop phase. [Wokwi starter](https://wokwi.com/projects/354858054593504257) · [Tiny Tapeout gate workshop](https://tinytapeout.com/guides/workshop/simulate-a-gate/)

### Workshop coverage gaps

| Lesson or activity | What a learner can do today | Functionality to add |
| --- | --- | --- |
| Wire a gate into the Tiny Tapeout template | Connect individual switches and lamps. The prepared two-gate file demonstrates a chip input and output in Wokwi. | Add named Tiny Tapeout input and output blocks so learners can distinguish the chip circuit from its test switches and lamps. |
| Light a letter with a secret input code | Build the decoder with gates and check each output on its own lamp. | Add a seven-segment display with individually wired segments so learners can check the actual letter. |
| Compare the latch and flip-flop near a clock edge | Change D before or after a manual clock flip, pause individual gate events and inspect settled rows. Each input action settles before the next. | Add a shared D/CLK/Q waveform and a way to schedule input transitions together or at chosen offsets. Physical setup and hold measurements would also require a timing model. |
| Shift a longer word or run several counter cycles | Drive each edge manually and use history to check every bit. The counter starts after clocking in 00 with Count low. | Add a repeatable pulse train with a cycle count and a way to stop on a chosen edge. |
| Take a learner-built circuit into Wokwi | Download the prepared AND–OR example or import its supported open-chain and feedback variants. | Export the active board to Wokwi diagram.json, expand reusable components into gates and map the exposed chip pins. |
| Test a learner's own design against a truth table | Read actual values in history and check the built-in module challenges. | Accept learner-authored input sequences and expected outputs, including clock pulses, and identify the first mismatching row. |

The first two rows come directly from the Wokwi gate workshop. Named chip pins would also give the export and truth-table activities a common input/output mapping. [Tiny Tapeout gate workshop](https://tinytapeout.com/guides/workshop/simulate-a-gate/) · [Tiny Tapeout truth-table testing](https://tinytapeout.com/digital_design/wokwi_automated_testing/)
