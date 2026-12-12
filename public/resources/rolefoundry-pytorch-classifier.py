"""RoleFoundry independent practice. Run with Python 3 and PyTorch on CPU.

Train on synthetic 8x8 images. Try changing only HIDDEN, compare on validation
data, then evaluate your final choice once with --test. Avoid tuning on test.
No network requests or downloads are made.
"""
import argparse

import torch
from torch import nn

HIDDEN = 12
EPOCHS = 40
SEED = 41


def images(n, seed):
    generator = torch.Generator().manual_seed(seed)
    labels = torch.arange(n) % 2  # horizontal (0) or vertical (1)
    offset = torch.randint(8, (n,), generator=generator)
    pixels = torch.randn(n, 8, 8, generator=generator) * 0.85
    for i in range(n):
        if labels[i] == 0:
            pixels[i, offset[i], :] += 1.0
        else:
            pixels[i, :, offset[i]] += 1.0
    return pixels, labels


def report(name, prediction, actual):
    matrix = torch.bincount(2 * actual + prediction, minlength=4).reshape(2, 2)
    print(name, "rows = actual, columns = predicted [horizontal, vertical]")
    print(matrix.tolist())
    print(f"Correct: {int(matrix.trace())}/{len(actual)}")


def main(test):
    torch.set_num_threads(1)
    torch.manual_seed(SEED)
    train_x, train_y = images(512, SEED)
    split, seed = ("test", SEED + 2) if test else ("validation", SEED + 1)
    x, y = images(100, seed)
    model = nn.Sequential(nn.Flatten(), nn.Linear(64, HIDDEN), nn.ReLU(), nn.Linear(HIDDEN, 2))
    optimizer = torch.optim.Adam(model.parameters(), lr=0.02)
    for _ in range(EPOCHS):
        optimizer.zero_grad()
        loss = nn.functional.cross_entropy(model(train_x), train_y)
        loss.backward()
        optimizer.step()

    model.eval()
    with torch.inference_mode():
        prediction = model(x).argmax(dim=1)
    print(f"PyTorch {torch.__version__}, CPU, seed={SEED}, hidden={HIDDEN}, epochs={EPOCHS}")
    print(f"Train: 512 images. Evaluation: {split}, 100 images, seed={seed}")
    report("Always horizontal", torch.zeros_like(y), y)
    report("Classifier", prediction, y)
    for i in (prediction != y).nonzero().flatten()[:3].tolist():
        print(f"{split} #{i}: actual={int(y[i])}, predicted={int(prediction[i])}")
        for row in x[i]:
            print("".join("#" if pixel > 0.5 else "." for pixel in row))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--test", action="store_true", help="Evaluate the final model on test data")
    main(parser.parse_args().test)
